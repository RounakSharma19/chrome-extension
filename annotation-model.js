"use strict";
(function(root){
 const clone=value=>JSON.parse(JSON.stringify(value));
 const bounds=item=>{
  const x=Number(item.x)||0,y=Number(item.y)||0;
  const w=Math.max(1,Number(item.width)||1),h=Math.max(1,Number(item.height)||1);
  return {x,y,width:w,height:h};
 };
 const uid=()=> "ann-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8);
 class AnnotationStore{
  constructor(items=[]){this.items=clone(items);this.selectedId=null;this.selectedIds=[];this.past=[];this.future=[];this.clipboard=[];this.transaction=null;}
  checkpoint(){this.past.push(clone(this.items));if(this.past.length>100)this.past.shift();this.future=[];}
  add(item){if(!item||!item.type)throw new TypeError("Annotation type is required");this.checkpoint();const value={id:item.id||uid(),opacity:1,rotation:0,locked:false,...clone(item)};this.items.push(value);this.select(value.id);return clone(value);}
  get(id){const item=this.items.find(value=>value.id===id);return item?clone(item):null;}
  list(){return clone(this.items);}
  select(id){this.selectedId=this.items.some(item=>item.id===id)?id:null;this.selectedIds=this.selectedId?[this.selectedId]:[];return this.get(this.selectedId);}
  selectMany(ids=[]){const valid=[...new Set(ids)].filter(id=>this.items.some(item=>item.id===id));this.selectedIds=valid;this.selectedId=valid.length===1?valid[0]:null;return this.selectedItems();}
  selectedItems(){return clone(this.items.filter(item=>this.selectedIds.includes(item.id)));}
  clearSelection(){this.selectedId=null;this.selectedIds=[];}
  beginTransaction(){if(this.transaction)return false;this.transaction={before:clone(this.items),changed:false};return true;}
  updateTransient(id,patch){const index=this.items.findIndex(value=>value.id===id);if(index<0||this.items[index].locked)return null;this.items[index]={...this.items[index],...clone(patch),id};if(this.transaction)this.transaction.changed=true;return clone(this.items[index]);}
  moveManyTransient(ids,dx,dy){const targets=this.items.filter(item=>ids.includes(item.id)&&!item.locked);if(!targets.length)return [];for(const item of targets){item.x=(Number(item.x)||0)+dx;item.y=(Number(item.y)||0)+dy;}if(this.transaction)this.transaction.changed=true;return clone(targets);}
  commitTransaction(){if(!this.transaction)return false;const transaction=this.transaction;this.transaction=null;if(!transaction.changed)return false;this.past.push(transaction.before);if(this.past.length>100)this.past.shift();this.future=[];return true;}
  cancelTransaction(){if(!this.transaction)return false;this.items=this.transaction.before;this.transaction=null;this.selectedIds=this.selectedIds.filter(id=>this.items.some(item=>item.id===id));this.selectedId=this.selectedIds.length===1?this.selectedIds[0]:null;return true;}
  update(id,patch){const index=this.items.findIndex(value=>value.id===id);if(index<0||this.items[index].locked)return null;this.checkpoint();this.items[index]={...this.items[index],...clone(patch),id};return clone(this.items[index]);}
  move(id,dx,dy){const item=this.get(id);if(!item||item.locked)return null;return this.update(id,{x:(Number(item.x)||0)+dx,y:(Number(item.y)||0)+dy});}
  moveMany(ids,dx,dy){const targets=this.items.filter(item=>ids.includes(item.id)&&!item.locked);if(!targets.length)return [];this.checkpoint();for(const item of targets){item.x=(Number(item.x)||0)+dx;item.y=(Number(item.y)||0)+dy;}return clone(targets);}
  resize(id,width,height){const item=this.get(id);if(!item||item.locked)return null;return this.update(id,{width:Math.max(1,width),height:Math.max(1,height)});}
  remove(id){const index=this.items.findIndex(value=>value.id===id);if(index<0||this.items[index].locked)return false;this.checkpoint();this.items.splice(index,1);this.selectedIds=this.selectedIds.filter(value=>value!==id);this.selectedId=this.selectedIds.length===1?this.selectedIds[0]:null;return true;}
  removeMany(ids){const removable=this.items.filter(item=>ids.includes(item.id)&&!item.locked);if(!removable.length)return 0;this.checkpoint();this.items=this.items.filter(item=>!ids.includes(item.id)||item.locked);this.clearSelection();return removable.length;}
  duplicate(id,offset=12){const item=this.get(id);if(!item)return null;const copy={...item,id:undefined,locked:false,x:(Number(item.x)||0)+offset,y:(Number(item.y)||0)+offset};return this.add(copy);}
  duplicateMany(ids,offset=12){const copies=this.items.filter(item=>ids.includes(item.id)).map(item=>({...clone(item),id:uid(),locked:false,x:(Number(item.x)||0)+offset,y:(Number(item.y)||0)+offset}));if(!copies.length)return [];this.checkpoint();this.items.push(...copies);this.selectMany(copies.map(item=>item.id));return clone(copies);}
  hitTest(x,y){for(let i=this.items.length-1;i>=0;i--){const item=this.items[i],r=bounds(item);if(!item.hidden&&x>=r.x-6&&x<=r.x+r.width+6&&y>=r.y-6&&y<=r.y+r.height+6)return clone(item);}return null;}
  setLocked(ids,locked=true){const targets=this.items.filter(item=>ids.includes(item.id)&&item.locked!==locked);if(!targets.length)return 0;this.checkpoint();targets.forEach(item=>item.locked=Boolean(locked));return targets.length;}
  reorder(id,direction){const index=this.items.findIndex(item=>item.id===id);if(index<0)return false;const target=direction==="front"?this.items.length-1:direction==="back"?0:direction==="forward"?index+1:index-1;if(target<0||target>=this.items.length||target===index)return false;this.checkpoint();const [item]=this.items.splice(index,1);this.items.splice(target,0,item);return true;}
  group(ids){const members=this.items.filter(item=>ids.includes(item.id));if(members.length<2)return null;const groupId="grp-"+uid();this.checkpoint();members.forEach(item=>item.groupId=groupId);return groupId;}
  ungroup(groupId){const members=this.items.filter(item=>item.groupId===groupId);if(!members.length)return 0;this.checkpoint();members.forEach(item=>delete item.groupId);return members.length;}
  align(ids,axis,edge="start"){const targets=this.items.filter(item=>ids.includes(item.id)&&!item.locked);if(targets.length<2||!["left","center","right","top","middle","bottom"].includes(edge))return false;this.checkpoint();const vertical=["top","middle","bottom"].includes(edge),values=targets.map(item=>bounds(item));const anchor=edge==="left"||edge==="top"?Math.min(...values.map(r=>vertical?r.y:r.x)):edge==="right"||edge==="bottom"?Math.max(...values.map(r=>vertical?r.y+r.height:r.x+r.width)):values.reduce((sum,r)=>sum+(vertical?r.y+r.height/2:r.x+r.width/2),0)/values.length;targets.forEach((item,i)=>{const r=values[i];if(vertical)item.y=edge==="top"?anchor:edge==="bottom"?anchor-r.height:anchor-r.height/2;else item.x=edge==="left"?anchor:edge==="right"?anchor-r.width:anchor-r.width/2;});return true;}
  copy(ids=this.selectedIds){this.clipboard=this.items.filter(item=>ids.includes(item.id)).map(clone);return this.clipboard.length;}
  paste(offset=12){if(!this.clipboard.length)return [];const copies=this.clipboard.map(item=>({...clone(item),id:uid(),locked:false,x:(Number(item.x)||0)+offset,y:(Number(item.y)||0)+offset}));this.checkpoint();this.items.push(...copies);this.selectMany(copies.map(item=>item.id));return clone(copies);}
  undo(){if(!this.past.length)return false;this.future.push(clone(this.items));this.items=this.past.pop();this.selectedIds=this.selectedIds.filter(id=>this.items.some(item=>item.id===id));this.selectedId=this.selectedIds.length===1?this.selectedIds[0]:null;return true;}
  redo(){if(!this.future.length)return false;this.past.push(clone(this.items));this.items=this.future.pop();this.selectedIds=this.selectedIds.filter(id=>this.items.some(item=>item.id===id));this.selectedId=this.selectedIds.length===1?this.selectedIds[0]:null;return true;}
  clear(){if(!this.items.length)return;this.checkpoint();this.items=[];this.clearSelection();}
 }
 root.ZenvoraAnnotations={AnnotationStore};
})(typeof globalThis!=="undefined"?globalThis:this);
