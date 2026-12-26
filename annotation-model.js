"use strict";
(function(root){
 const clone=value=>JSON.parse(JSON.stringify(value));
 const bounds=item=>{
  const x=Number(item.x)||0,y=Number(item.y)||0;
  const w=Math.max(1,Number(item.width)||1),h=Math.max(1,Number(item.height)||1);
  return {x,y,width:w,height:h};
 };
 class AnnotationStore{
  constructor(items=[]){this.items=clone(items);this.selectedId=null;this.past=[];this.future=[];}
  checkpoint(){this.past.push(clone(this.items));if(this.past.length>100)this.past.shift();this.future=[];}
  add(item){if(!item||!item.type)throw new TypeError("Annotation type is required");this.checkpoint();const value={id:item.id||("ann-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8)),opacity:1,rotation:0,...clone(item)};this.items.push(value);this.selectedId=value.id;return clone(value);}
  get(id){const item=this.items.find(value=>value.id===id);return item?clone(item):null;}
  list(){return clone(this.items);}
  select(id){this.selectedId=this.items.some(item=>item.id===id)?id:null;return this.get(this.selectedId);}
  update(id,patch){const index=this.items.findIndex(item=>item.id===id);if(index<0)return null;this.checkpoint();this.items[index]={...this.items[index],...clone(patch),id};return clone(this.items[index]);}
  move(id,dx,dy){const item=this.get(id);if(!item)return null;return this.update(id,{x:(Number(item.x)||0)+dx,y:(Number(item.y)||0)+dy});}
  resize(id,width,height){const item=this.get(id);if(!item)return null;return this.update(id,{width:Math.max(1,width),height:Math.max(1,height)});}
  remove(id){const index=this.items.findIndex(item=>item.id===id);if(index<0)return false;this.checkpoint();this.items.splice(index,1);if(this.selectedId===id)this.selectedId=null;return true;}
  duplicate(id,offset=12){const item=this.get(id);if(!item)return null;const copy={...item,id:undefined,x:(Number(item.x)||0)+offset,y:(Number(item.y)||0)+offset};return this.add(copy);}
  hitTest(x,y){for(let i=this.items.length-1;i>=0;i--){const item=this.items[i],r=bounds(item);if(x>=r.x-6&&x<=r.x+r.width+6&&y>=r.y-6&&y<=r.y+r.height+6)return clone(item);}return null;}
  undo(){if(!this.past.length)return false;this.future.push(clone(this.items));this.items=this.past.pop();if(!this.items.some(item=>item.id===this.selectedId))this.selectedId=null;return true;}
  redo(){if(!this.future.length)return false;this.past.push(clone(this.items));this.items=this.future.pop();return true;}
  clear(){if(!this.items.length)return;this.checkpoint();this.items=[];this.selectedId=null;}
 }
 root.ZenvoraAnnotations={AnnotationStore};
})(typeof globalThis!=="undefined"?globalThis:this);
