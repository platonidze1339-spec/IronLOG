const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

const modules=['state','workout-model','utils','history-data','local-store','storage','backup','screens/recovery','screens/profile'];
const api=Object.assign({},...modules.map(name=>require('../js/'+name+'.js')));
const initial=structuredClone(api.state);
function fixture(){
  const data=new Map();
  const localStorage={
    getItem:key=>data.has(key)?data.get(key):null,
    setItem:(key,value)=>data.set(key,value),
    removeItem:key=>data.delete(key)
  };
  Object.assign(api.state,structuredClone(initial));
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:localStorage});
  globalThis.document={getElementById:()=>({classList:{add(){},remove(){}}})};
  const ctx=vm.createContext({...api,localStorage,console});
  const run=code=>vm.runInContext(code,ctx);
  run(`
    const row=(weight,reps,done=true,isWarmup=false)=>({weight,reps,rir:'3',done,isWarmup});
    const make=(i,sets)=>({id:'s'+i,date:'2026-01-0'+i,createdAt:i,day:1,exercises:[{name:'Жим',sets}]});
    const a=make(1,[row('60','8'),row('60','8')]);
    const b=make(2,[row('62,5','8'),row('60','8')]);
  `);
  return {run,data,localStorage};
}
test('Старые записи без галочек и новые записи с галочками',()=>{
  const {run}=fixture();
  assert.equal(run("workoutTotals(make(1,[row('60','8',false),row('60','8',false)])).tonnage"),960);
  assert.equal(run("workoutTotals(make(1,[row('60','8'),row('60','8',false),row('30','10',true,true)])).tonnage"),480);
  assert.equal(run("workoutTotals(make(1,[row('','9')])).sets"),1);
});
test('Проверка строк и дробного веса',()=>{
  const {run}=fixture();
  for(const [w,r,err] of [['','8',''],['62,5','8',''],['','0','reps'],['50','3.5','reps'],['-5','8','weight'],['30','', 'reps']]){
    assert.equal(run('setError('+JSON.stringify({weight:w,reps:r})+')'),err);
  }
  assert.equal(run('workoutTotals(b).tonnage'),980);
});
test('Сортировка не меняет исходный массив, правки обновляют индекс и итоги',()=>{
  const {run}=fixture();
  assert.equal(run("state.history=[a,b];HistoryData.index(state.history).newest[0].id"),'s2');
  assert.equal(run('state.history[0].id'),'s1');
  assert.equal(run("HistoryData.index(state.history).month('2026-01').length"),2);
  assert.equal(run('HistoryData.index(state.history).gains.get(b).size'),1);
  assert.equal(run('HistoryData.summary(a).tonnage'),960);
  assert.equal(run("state.history=[make(1,[row('80','10')])];HistoryData.summary(HistoryData.index(state.history).newest[0]).tonnage"),800);
});
test('Подбор прошлого результата по дате исключает будущие записи',()=>{
  const {run}=fixture();
  run('state.history=[a,b]');
  assert.equal(run("getLastExerciseHistory(a.exercises[0],'s1',a.date)"),null);
  assert.equal(run("getLastExerciseHistory(b.exercises[0],'s2',b.date).sets[0].weight"),'60');
});
test('Подсказки v18.1 работают с неизменным RIR, без RIR не срабатывают',()=>{
  const {run}=fixture();
  run("state.settings.weightHints=true;state.history=[a,make(2,[row('60','8'),row('60','8')])]");
  assert.match(run('weightSuggestion(a.exercises[0],null,b.date)'),/61,5/);
  assert.equal(run("a.exercises[0].sets[0].rir='';weightSuggestion(a.exercises[0],null,b.date)"),'');
});
test('Старый JSON, полный экспорт и отказ для неполной копии',()=>{
  const {run}=fixture();
  assert.equal(run('prepareBackup({program:[],history:[a]}).history[0].id'),'s1');
  assert.equal(run('state.history=[a,b];prepareBackup(JSON.parse(JSON.stringify(backupSnapshot()))).history.length'),2);
  assert.throws(()=>run('prepareBackup({version:2,history:[],program:[]})'));
});
test('Сбой второй записи возвращает предыдущее значение первого ключа',()=>{
  const {run,localStorage,data}=fixture();
  data.set('a','1');
  localStorage.setItem=(key,val)=>{if(key==='b')throw Error('quota');data.set(key,val)};
  assert.equal(run('writeBatch({a:2,b:3})'),false);
  assert.equal(data.get('a'),'1');
  assert.equal(data.has('b'),false);
});
test('Все локальные скрипты приложения входят в офлайн-комплект',()=>{
  const cache=read('sw.js');
  const html=read('index.html');
  assert.deepEqual([...html.matchAll(/<script[^>]* src="([^"]+)"/g)].map(m=>m[1]),['./js/app.js']);
  assert.match(html,/<script type="module" src=".\/js\/app.js">/);
  const visited=new Set();
  function visit(file){
    if(visited.has(file)) return;
    visited.add(file);
    assert.ok(cache.includes("'./"+file+"'"),file);
    if(file.startsWith('vendor/'))return;
    for(const [,dep] of read(file).matchAll(/^import\s+(?:[^;]+?\s+from\s+)?['"]([^'"]+)['"]/gm)){
      visit(path.posix.join(path.posix.dirname(file),dep));
    }
  }
  visit('js/app.js');
  const files=fs.readdirSync(path.join(root,'js'),{recursive:true}).filter(f=>f.endsWith('.js'));
  for(const file of files) assert.ok(visited.has('js/'+file.replaceAll('\\','/')),file);
  assert.ok(visited.has('vendor/chart.umd.js'));
  assert.ok(cache.includes("const BUILD = '"+require('../js/release.js').IRONLOG_RELEASE.build+"'"));
});
test('Семь календарных дней, пропуски, дубли и границы месяца',()=>{
  const {run}=fixture();
  const input=[['2024-04-02',82],['2024-03-26',70],['2024-03-27',75],['2024-03-27',78],['2024-04-09',81.1]];
  assert.deepEqual(JSON.parse(run('state.weightLog='+JSON.stringify(input.map(([date,weight])=>({date,weight})))+'; JSON.stringify(computeWeightSeriesWithAvg7().map(e=>e.avg7))')),[70,74,80,81.1]);
});
test('Недели на границах летнего и зимнего времени',()=>{
  const {run}=fixture();
  for(const date of ['2026-04-04','2026-10-31']){
    const entries=Array.from({length:15},(_,i)=>({date:new Date(Date.parse(date)-i*86400000).toISOString().slice(0,10),i}));
    assert.deepEqual(JSON.parse(run('JSON.stringify(previousWeightWeek('+JSON.stringify(entries)+',"'+date+'").map(e=>e.i))')),[7,8,9,10,11,12,13]);
  }
});
test('Импорт разделяет ID тренировок и отклоняет неоднозначные дни и даты',()=>{
  const {run}=fixture();
  assert.equal(run('new Set(prepareBackup({program:[],history:[a,a]}).history.map(w=>w.id)).size'),2);
  assert.throws(()=>run('prepareBackup({program:[{day:1,exercises:[]},{day:"1",exercises:[]}],history:[]})'),/Duplicate day/);
  assert.equal(run('prepareBackup({program:[{day:null,exercises:[]},{day:1,exercises:[]}],history:[]}).program[0].day'),2);
  assert.throws(()=>run('prepareBackup({program:[],history:[],weightLog:[{date:"2026-02-29",weight:70}]})'));
  assert.equal(run('validDateISO("2024-02-29") && !validBodyWeight("-50") && !validBodyWeight("999")'),true);
});
test('Переименование, лучший подход при одинаковом весе и разминочные строки',()=>{
  const {run}=fixture();
  run("state.history=[a,b];a.exercises[0].exId='press';b.exercises[0].exId='press';b.exercises[0].name='Новое';b.exercises[0].sets.push(row('62.5','10'),row('20','10',false,true))");
  assert.match(run('HistoryData.index(state.history).gains.get(b).get(b.exercises[0])'),/62,5 × 10$/);
  assert.equal(run("getLastExerciseHistory({exId:'press',name:'Другое'}).sets.at(-1).weight"),'20');
  assert.equal(run("getLastExerciseHistory({exId:'wrong',name:'Новое'})"),null);
  run("state.settings.weightHints=true;b.exercises[0].sets=a.exercises[0].sets");
  assert.match(run("weightSuggestion({name:'Другое',exId:'press'})"),/61,5/);
});
test('Привязка старых упражнений не меняет исходные объекты',()=>{
  const {run}=fixture();
  assert.equal(run("linkHistoryToProgram([a],[{exercises:[{id:'p',name:'Жим'}]}])[0].exercises[0].exId"),'p');
  assert.equal(run('a.exercises[0].exId'),undefined);
});
test('Пустые галочки не включают режим отмеченных подходов',()=>{
  const {run}=fixture();
  assert.equal(run("workoutTotals(make(1,[row('',''),row('60','5',false)])).tonnage"),300);
  assert.equal(run("workoutTotals(make(1,[row('',''),row('60','5')])).sets"),1);
});
test('Разминка и рабочие подходы разных дней, старые ID и RIR',()=>{
  const {run}=fixture();
  run(`
    state.program=['one','two'].map(id=>({exercises:[{id,name:'Жим'}]}));
    a.exercises[0].exId='one';
    b.exercises[0].exId='two';
    b.exercises[0].sets=a.exercises[0].sets.map(s=>({...s}));
    const c=make(3,[row('25','10',false,true),row('','',false)]);
    c.exercises[0].exId='one';
    state.history=[b,a,c];
    state.settings.weightHints=true;
    const prev=getLastExerciseHistory(a.exercises[0],null,c.date);
  `);
  assert.equal(run("getMatchingPrevSet(prev,[row('','',false,true)],0).weight"),'25');
  assert.equal(run("getMatchingPrevSet(prev,[row('','')],0).weight"),'60');
  assert.match(run('weightSuggestion(a.exercises[0],null,c.date)'),/61,5/);
  assert.equal(run("getLastExerciseHistory({name:'Жим',exId:'other'},null,c.date)"),null);
  assert.equal(run("b.exercises[0].sets[0].done=false;weightSuggestion(a.exercises[0],null,c.date)"),'');
});
