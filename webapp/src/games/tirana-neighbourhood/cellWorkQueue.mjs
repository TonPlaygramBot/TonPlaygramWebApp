/** Retain partially built cells as the viewer moves; cancel only obsolete work.
 * Dependencies are submitted before details. Generators release partial buffers
 * in finally blocks when cancelled or disposed. */
export class CellWorkQueue {
  jobs = new Map();
  // Optional first slices share the regular time / step budget. A neighbourhood
  // spanning a district seam must not wait behind a whole 960 m block.
  first = new Set();
  sync(tasks) {
    const next=new Map();
    const first=new Set();
    for(const task of tasks){
      const existing=this.jobs.get(task.key);
      next.set(task.key,existing||task.create());
      if(task.startFirst)first.add(task.key);
    }
    this.first=first;
    for(const [key,job] of this.jobs)if(!next.has(key))job.return();
    this.jobs=next;
  }
  run(budget,maxSteps,clock=()=>performance.now()) {
    const start=clock();let steps=0;
    for(const key of this.first){
      if(steps>=maxSteps||clock()-start>=budget)return;
      this.first.delete(key);
      steps++;
      if(this.jobs.get(key).next().done)this.jobs.delete(key);
    }
    for(const [key,job] of this.jobs){
      while(clock()-start<budget&&steps++<maxSteps){if(job.next().done){this.jobs.delete(key);break;}}
      if(clock()-start>=budget||steps>=maxSteps)break;
    }
  }
  get length(){return this.jobs.size;}
  dispose(){for(const job of this.jobs.values())job.return();this.jobs.clear();this.first.clear();}
}
