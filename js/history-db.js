import { STORAGE_KEYS, state } from './state.js';
import {
  blockedKeys,
  historyConflict,
  isObject,
  programVersion,
  sanitizeHistory,
  setProgramVersion,
  storageWarning,
  writeBatch
} from './local-store.js';
import { notifyCommit } from './store-events.js';
import { newId, showToast } from './utils.js';

// Порядок записей сохраняется независимо от даты тренировки.
const HistoryDB = (() => {
  let db, revision, ranks, base, remoteEdit=null;
  const marker='ironlog_idb_v1';

  let opening,obsolete=false;
  async function connect(){
    if(obsolete) throw Error('Schema changed');
    if(db) return;
    if(!opening) opening=openDatabase().finally(()=>{opening=null;});
    return opening;
  }
  function openDatabase() {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('ironlog-history',2);
      req.onblocked=()=>showToast('Закрой другие вкладки IronLog для обновления базы.','info');
      req.onupgradeneeded=e=>{
        if(e.oldVersion) return;
        req.result.createObjectStore('workouts',{keyPath:'id'});
        req.result.createObjectStore('meta');
      };
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        db=req.result;
        db.onversionchange=()=>{obsolete=true;req.result.close();db=null; storageWarning('База обновлена в другой вкладке. Скачай JSON и обнови страницу.');};
        db.onclose=()=>{if(db===req.result) db=null;};
        resolve();
      };
    });
  }

  // Проверка версии и изменение записей выполняются в одной транзакции.
  async function transact(mode,run) {
    if(!db) await connect();
    let tx;
    try {tx=db.transaction(['meta','workouts'],mode);}
    catch(error){
      // Повторяем только открытие транзакции, до первой операции записи.
      if(error.name!=='InvalidStateError'||obsolete) throw error;
      db=null;
      await connect();
      tx=db.transaction(['meta','workouts'],mode);
    }
    return new Promise((resolve,reject)=>{
      const meta=tx.objectStore('meta'), rows=tx.objectStore('workouts');
      let result, failure, rollback;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>{
        try { rollback?.(); } finally { reject(failure||tx.error||Error('Transaction aborted')); }
      };
      const session=mode==='readwrite'?meta.get('session'):null;
      const get=meta.get('revision');
      get.onsuccess=()=>{
        try { result=run(get.result,rows,meta,fn=>rollback=fn,session?.result); }
        catch(e){failure=e;tx.abort();}
      };
    });
  }

  function replace(rows,list) {
    rows.clear();
    const order=new Map();
    list.forEach((item,i)=>{
      const rank=list.length-i;
      if(order.has(item.id)) throw Error('Duplicate workout');
      order.set(item.id,rank);
      rows.add({id:item.id,rank,item});
    });
    return order;
  }

  // Одна очередь для транзакций и обновления локальных версий после commit.
  let tail=Promise.resolve(), writes=0;
  function enqueue(run){
    const job=tail.then(run);
    tail=job.catch(()=>{});
    return job;
  }
  function read(onlyChanged=false){
    return enqueue(()=>readNow(onlyChanged));
  }

  // Вызывать отдельно от обновления истории: у черновиков своя частота записи.
  function refreshInactiveDrafts(){
    return enqueue(async()=>{
      const generation=writes;
      const request=await transact('readonly',(_,rows,meta)=>meta.get('session'));
      if(generation!==writes) return false;
      const remote=request.result[DRAFT], known=base[DRAFT];
      for(const id of new Set([...Object.keys(known),...Object.keys(remote)])){
        if(id===String(state.activeDay)||!same(state.drafts[id],known[id])||same(remote[id],known[id])) continue;
        if(!Object.hasOwn(remote,id)){
          delete known[id];
          delete state.drafts[id];
        } else {
          known[id]=remote[id];
          state.drafts[id]=structuredClone(remote[id]);
        }
      }
      return true;
    });
  }

  function syncView(safe){
    return enqueue(async()=>{
      if(!safe()) return false;
      const generation=writes;
      const snapshot=await transact('readonly',(version,rows,meta)=>{
        if(version===undefined) throw Error('History missing');
        return {version,rows:version===revision?null:rows.getAll(),session:meta.get('session')};
      });
      if(!safe()||generation!==writes) return false;
      if(snapshot.rows){
        const records=snapshot.rows.result.sort((a,b)=>b.rank-a.rank);
        ranks=new Map(records.map(r=>[r.id,r.rank]));
        state.history=records.map(r=>r.item);
        revision=snapshot.version;
      }
      // Не принимаем чужую правку за свою базовую версию.
      const session=snapshot.session.result;
      remoteEdit=session[EDIT]??null;
      if(!remoteEdit && state.editingWorkoutId==null) base[EDIT]=null;
      const remote=session[DRAFT],known=base[DRAFT];
      for(const id of new Set([...Object.keys(known),...Object.keys(remote)])){
        if(!same(state.drafts[id],known[id])||same(remote[id],known[id])) continue;
        // syncView запускается только вне тренировки и не заменяет изменённый локально ввод.
        if(Object.hasOwn(remote,id)){
          known[id]=remote[id];
          state.drafts[id]=structuredClone(remote[id]);
        } else {
          delete known[id];
          delete state.drafts[id];
        }
      }
      return true;
    });
  }

  async function readNow(onlyChanged=false) {
    const snapshot=await transact('readonly',(version,rows)=>{
      if(version===undefined) throw Error('History missing');
      if(onlyChanged && version===revision) return null;
      return {version,all:rows.getAll()};
    });
    if(!snapshot) return;
    const records=snapshot.all.result.sort((a,b)=>b.rank-a.rank);
    const list=records.map(r=>r.item);
    ranks=new Map(records.map(r=>[r.id,r.rank]));
    revision=snapshot.version;
    state.history=list;
  }

  const {DRAFT,EDIT}=STORAGE_KEYS;
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

  // Сравниваем только изменённые дни. Чужие изменения не копируем в локальную
  // базовую версию, пока вкладка их не прочитала в интерфейс.
  function stage(current,changes,meta,replaceAll=false){
    if(!(DRAFT in changes || EDIT in changes)) return base;
    const next={...base,...changes};
    if(replaceAll){
      if(!same(current,base)) return null;
      meta.put(next,'session');
      return next;
    }
    const merged=current[DRAFT];
    for(const id of new Set([...Object.keys(base[DRAFT]),...Object.keys(next[DRAFT])])){
      const old=base[DRAFT][id],value=next[DRAFT][id];
      if(same(old,value)) continue;
      if(!same(merged[id],old) && (value===undefined || !same(merged[id],value))) return null;
      if(value===undefined) delete merged[id];
      else merged[id]=value;
    }
    if(EDIT in changes){
      if(!same(current[EDIT],base[EDIT])&&!same(current[EDIT],changes[EDIT])) return null;
      current[EDIT]=changes[EDIT];
    }
    meta.put(current,'session');
    return next;
  }

  function split(values){
    const local={...values},session={};
    for(const key of [DRAFT,EDIT]) if(key in local){
      session[key]=structuredClone(local[key]);
      delete local[key];
    }
    return {local:structuredClone(local),session};
  }

  async function persist(values){
    const snapshot=split(values);
    writes++;
    return enqueue(()=>persistNow(snapshot));
  }

  async function persistNow({session,local}){
    const result=await transact('readwrite',(_rev,_rows,meta,onAbort,current)=>{
      if(STORAGE_KEYS.PROGRAM in local &&
         (localStorage.getItem(STORAGE_KEYS.PROGRAM)!==programVersion || !same(current[DRAFT],base[DRAFT]))) return null;
      const next=stage(current,session,meta);
      if(!next) return null;
      storeLocal(local,onAbort);
      return next;
    });
    if(!result) return historyConflict();
    if(STORAGE_KEYS.PROGRAM in local) setProgramVersion(JSON.stringify(local[STORAGE_KEYS.PROGRAM]));
    base=result;
    notifyCommit(STORAGE_KEYS.PROGRAM in local?'all':'draft');
    return true;
  }

  function storeLocal(changes,onAbort,restoring=false){
    if(!Object.keys(changes).length) return;
    const old=Object.keys(changes).map(k=>[k,localStorage.getItem(k),JSON.stringify(changes[k])]);
    if(!writeBatch(changes,restoring)) throw Error('Local write failed');
    onAbort(()=>{
      for(const [k,value,next] of old){
        if(localStorage.getItem(k)!==next) continue;
        if(value===null) localStorage.removeItem(k);
        else localStorage.setItem(k,value);
      }
    });
  }

  async function init(repair=false) {
    await connect();
    const legacy=localStorage.getItem(STORAGE_KEYS.HISTORY);
    const raw=[DRAFT,EDIT].map(k=>localStorage.getItem(k));
    let copied=false;
    const migrated=await transact('readwrite',(version,rows,meta,_,current)=>{
      if(current===undefined){
        const valid=d=>isObject(d)&&Array.isArray(d.exercises)&&d.exercises.every(e=>isObject(e)&&Array.isArray(e.sets)&&e.sets.every(isObject));
        function parseLegacy(value,check,fallback){
          if(value===null) return fallback;
          try {
            const data=JSON.parse(value);
            if(!check(data)) throw Error('Invalid draft');
            return data;
          } catch(error) {
            if(!repair) throw error;
            meta.put(raw,'legacySessionBeforeRepair');
            return fallback;
          }
        }
        const drafts=parseLegacy(raw[0],v=>isObject(v)&&Object.values(v).every(valid),{});
        const edit=parseLegacy(raw[1],v=>v===null||valid(v?.draft),null);
        meta.add({[DRAFT]:drafts,[EDIT]:edit},'session');
        copied=true;
      }
      if(version!==undefined) return false;
      if(localStorage.getItem(marker)&&!repair) throw Error('Missing database');
      const count=rows.count();
      let list;
      try{
        list=JSON.parse(legacy??'[]');
        if(!Array.isArray(list)||list.some(w=>!isObject(w)||!Array.isArray(w.exercises)||
            w.exercises.some(e=>!isObject(e)||!Array.isArray(e.sets)||e.sets.some(s=>!isObject(s)))))
          throw Error('Invalid legacy history');
      }catch(error){
        if(!repair) throw error;
        meta.put(legacy,'legacyHistoryBeforeRepair');
        list=[];
      }
      const seen=new Set();
      const clean=sanitizeHistory(list);
      for(const w of clean){
        if(seen.has(w.id)) w.id=newId('w');
        seen.add(w.id);
      }
      const migration={used:false};
      count.onsuccess=()=>{
        // Отсутствие ревизии не означает, что история пуста.
        if(count.result){
          if(!repair) return rows.transaction.abort();
          meta.put(Date.now(),'revision');
          return;
        }
        try{
          replace(rows,clean);
          meta.put(1,'revision');
          migration.used=true;
        }catch{rows.transaction.abort();}
      };
      return migration;
    });
    await readNow();
    const check=await transact('readonly',(_,rows,meta)=>meta.get('session'));
    base=check.result;
    if(!base) throw Error('Missing session');
    if(copied) [DRAFT,EDIT].forEach((key,i)=>{
      if(raw[i]!==null && localStorage.getItem(key)===raw[i]) localStorage.removeItem(key);
    });
    // Старую копию удаляем только после успешного чтения новой базы.
    if(migrated?.used && legacy!==null && localStorage.getItem(STORAGE_KEYS.HISTORY)===legacy)
      localStorage.removeItem(STORAGE_KEYS.HISTORY);
    localStorage.setItem(marker,'1');
    if(localStorage.getItem(STORAGE_KEYS.HISTORY)!==null)
      showToast('Обнаружена история старой версии. Сохрани её отдельно перед импортом.','error');
  }

  async function save(list,changes,options={}) {
    const snapshot=split(changes);
    const before=state.history;
    const params={...options,backup:options.backup?structuredClone(options.backup):null};
    writes++;
    return enqueue(()=>saveNow(list,before,snapshot,params));
  }

  async function saveNow(list,before,{session,local},{append=false,backup=null,changed=null}) {
    if(before!==state.history) return historyConflict();
    const result=await transact('readwrite',(version,rows,meta,onAbort,current)=>{
      if(version!==revision) return null;
      if(!backup && STORAGE_KEYS.PROGRAM in local &&
          (localStorage.getItem(STORAGE_KEYS.PROGRAM)!==programVersion || !same(current[DRAFT],base[DRAFT]))) return null;
      const next=stage(current,session,meta,!!backup);
      if(!next) return null;
      let order;
      if(backup){
        meta.put(backup,'beforeImport');
        if(blockedKeys.size) meta.put(Object.fromEntries([...blockedKeys].map(k=>[k,localStorage.getItem(k)])),'corruptBeforeImport');
        order=replace(rows,list);
      } else if(append){
        const item=list[0],rank=(ranks.get(before[0]?.id)||0)+1;
        rows.add({id:item.id,rank,item});
        order=()=>ranks.set(item.id,rank);
      } else {
        const previous=new Map(before.map(w=>[w.id,w]));
        const removed=[];
        for(const item of list){
          if(!previous.has(item.id)) throw Error('Unknown workout');
          if(changed?.has(item)||previous.get(item.id)!==item)
            rows.put({id:item.id,rank:ranks.get(item.id),item});
          previous.delete(item.id);
        }
        for(const id of previous.keys()){ rows.delete(id); removed.push(id); }
        order=()=>removed.forEach(id=>ranks.delete(id));
      }
      meta.put(version+1,'revision');
      storeLocal(local,onAbort,!!backup);
      return {order,version:version+1,next};
    });
    if(!result) return historyConflict();
    if(STORAGE_KEYS.PROGRAM in local) setProgramVersion(JSON.stringify(local[STORAGE_KEYS.PROGRAM]));
    base=result.next;
    if(backup){
      for(const key of Object.keys(local)) blockedKeys.delete(key);
      ranks=result.order;
    }
    else result.order();
    revision=result.version;
    state.history=list;
    notifyCommit(backup?'import':STORAGE_KEYS.PROGRAM in local?'all':'history');
    return true;
  }
  // Аварийный импорт не загружает повреждённые записи в рабочую модель.
  async function recoverBackup(list,values){
    const {session,local}=split(values);
    await transact('readwrite',(version,rows,meta,onAbort,current)=>{
      const old=rows.getAll();
      const raw=Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('ironlog_')&&k!=='ironlog_sync_signal').map(k=>[k,localStorage.getItem(k)]));
      old.onsuccess=()=>meta.put({rows:old.result,session:current,version,raw},'beforeRepairImport');
      replace(rows,list);
      meta.put(session,'session');
      meta.put(Number.isSafeInteger(version)?version+1:Date.now(),'revision');
      storeLocal(local,onAbort,true);
    });
    notifyCommit('import');
    return true;
  }
  function hasLocalChanges(){
    return !same(state.drafts,base[DRAFT])||state.editingWorkoutId!=null;
  }
  return {hasLocalChanges,remoteEditId:()=>remoteEdit?.workoutId,recoverBackup,init,read,save,persist,syncView,idle:()=>tail,refreshInactiveDrafts,session:()=>structuredClone(base)};
})();

export { HistoryDB };
