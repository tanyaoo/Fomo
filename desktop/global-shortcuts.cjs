'use strict';
// The registration return value and isRegistered reflect this application only;
// a rejected key is unavailable, not proof that a particular other app owns it.
class GlobalShortcutRegistry {
  constructor({bridge,bindings,onConflict=()=>{},onActionFailure=()=>{}}){this.bridge=bridge;this.bindings=bindings.map(binding=>({...binding,state:'unavailable'}));this.onConflict=onConflict;this.onActionFailure=onActionFailure;}
  registerUnavailable(){
    for(const binding of this.bindings){
      if(binding.state==='registered'){
        try{if(this.bridge.isRegistered(binding.accelerator))continue;}catch{}
        binding.state='unavailable';
      }
      try{
        const registered=this.bridge.register(binding.accelerator,()=>{Promise.resolve().then(binding.action).catch(error=>{try{this.onActionFailure(binding.id,error);}catch{}});});
        binding.state=registered===true&&this.bridge.isRegistered(binding.accelerator)?'registered':'unavailable';
      }catch{binding.state='error';}
      if(binding.state!=='registered')try{this.onConflict(binding.id,binding.state);}catch{}
    }
    return this.snapshot();
  }
  snapshot(){return this.bindings.map(b=>{if(b.state==='registered')try{if(!this.bridge.isRegistered(b.accelerator))b.state='unavailable';}catch{b.state='error';}return {id:b.id,accelerator:b.accelerator,state:b.state};});}
}
module.exports={GlobalShortcutRegistry};
