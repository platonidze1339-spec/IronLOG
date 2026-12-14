const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

function fixture(){
  const data=new Map();
  const localStorage={
    getItem:key=>data.has(key)?data.get(key):null,
    setItem:(key,value)=>data.set(key,value),
    removeItem:key=>data.delete(key)
  };
  const ctx=vm.createContext({localStorage,console});
  const run=code=>vm.runInContext(code,ctx);
  for(const name of ['state','workout-model','templates','utils','history-data','storage','backup','screens/recovery','screens/workout','screens/profile']){
    run(read('js/'+name+'.js'));
  }
  run(`
    showToast=()=>{};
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
  const scripts=[...read('index.html').matchAll(/<script src="([^"]+)"/g)];
  assert.ok(scripts.length>20);
  for(const [,src] of scripts){
    assert.ok(src.startsWith('./')&&cache.includes("'"+src+"'"),src);
    assert.ok(fs.existsSync(path.join(root,src)),src);
  }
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
