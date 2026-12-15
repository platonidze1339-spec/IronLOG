import { showToast } from './utils.js';

// Последовательно запускаем асинхронные операции в текущей вкладке.
// Между вкладками работают Web Locks и проверка ревизии в IndexedDB.
const withHistoryLock = (() => {
  let tail=Promise.resolve();
  return fn=>{
    const run=()=>navigator.locks?.request
      ? navigator.locks.request('ironlog-history-v1',fn)
      : fn();
    tail=tail.then(run).catch(error=>{
      console.error('IronLog: history write',error);
      showToast('Не удалось сохранить. Проверь свободное место и историю.','error');
      return false;
    });
    return tail;
  };
})();

export { withHistoryLock };
