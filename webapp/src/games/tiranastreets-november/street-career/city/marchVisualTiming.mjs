/** Local, passive timing of visual scene preparation; all values are elapsed
 * milliseconds since actual demand. No wall-clock date, identity, position,
 * gameplay data or network telemetry. A new demand replaces the last record. */
export function createMarchVisualTiming(now = () => performance.now()) {
  const started = now();
  const record = {state:'loading', marks:{}, cache:{}};
  const phaseNames = new Set(['importsReady','requiredBytesReady','requiredBytesFailed',
    'optionalBytesReady','optionalBytesFailed','requiredParsed','optionalParsed',
    'optionalParseFailed','modelsReady','actorsReady','sceneReady','firstVisualUpdate']);
  const cacheSources = new Set(['memory-ready','shared-transfer','new-transfer']);
  const open = () => record.state!=='failed' && record.state!=='cancelled';
  return {record,
    mark(phase) {
      if (!open() || !phaseNames.has(phase) || Object.hasOwn(record.marks,phase)) return;
      const elapsed = Math.max(0,now()-started);
      if (Number.isFinite(elapsed)) record.marks[phase]=elapsed;
    },
    source(asset,source) {
      if(open() && (asset==='required'||asset==='optional') && cacheSources.has(source)
        && !Object.hasOwn(record.cache,asset)) record.cache[asset]=source;
    },
    finish(state) {
      if (record.state==='loading' && ['ready','failed','cancelled'].includes(state)) record.state=state;
    }
  };
}
