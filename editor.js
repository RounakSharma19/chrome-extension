const canvas=document.getElementById("canvas");
const ctx=canvas.getContext("2d",{willReadFrequently:true});
const statusEl=document.getElementById("editor-status");
const undoButton=document.getElementById("undo"),redoButton=document.getElementById("redo");
const exportButton=document.getElementById("export"),copyButton=document.getElementById("copy");
const formatSelect=document.getElementById("format"),colorInput=document.getElementById("color"),sizeInput=document.getElementById("size");
const blurInput=document.getElementById("blur-strength");
let tool="pen",drawing=false,start=null,last=null,baseImage=null,history=[],historyIndex=-1,activeCapture=null;
let cropRect=null,cropDrag=null,textPoint=null,historyRecordId=null,activeText=null,textDrag=null,markerCount=1,lookBase=null;
const annotationStore=new ZenvoraAnnotations.AnnotationStore();
const overlay=document.createElement("canvas"),overlayCtx=overlay.getContext("2d");overlay.className="annotation-overlay";overlay.setAttribute("aria-hidden","true");$("canvas-wrap").appendChild(overlay);let annotationDrag=null;
const $=id=>document.getElementById(id);
const themeButton=$("editor-theme");
function applyEditorTheme(theme){document.body.dataset.theme=theme==="dark"?"dark":"light";themeButton.textContent=theme==="dark"?"☼ Light":"◐ Dark";themeButton.setAttribute("aria-label",theme==="dark"?"Switch to light theme":"Switch to dark theme");}
chrome.storage.sync.get(["uiTheme","filenameBase","jpegQuality"],result=>{const failed=Boolean(chrome.runtime.lastError);applyEditorTheme(failed?"light":result.uiTheme||"light");$("filename-template").value=!failed&&typeof result.filenameBase==="string"?result.filenameBase:"";$("jpeg-quality").value=!failed&&Number.isFinite(result.jpegQuality)?Math.max(40,Math.min(100,result.jpegQuality)):95;$("jpeg-quality-value").textContent=$("jpeg-quality").value+"%";if(failed)setStatus("Preferences unavailable; using defaults for this session.");});
themeButton.addEventListener("click",()=>{const next=document.body.dataset.theme==="dark"?"light":"dark";applyEditorTheme(next);chrome.storage.sync.set({uiTheme:next});});
$("open-history").addEventListener("click",()=>chrome.tabs.create({url:chrome.runtime.getURL("history.html")}));
$("filename-template").addEventListener("change",()=>chrome.storage.sync.set({filenameBase:$("filename-template").value.trim()},()=>{if(chrome.runtime.lastError)setStatus("Filename preference could not be saved.");}));
$("jpeg-quality").addEventListener("input",()=>{$("jpeg-quality-value").textContent=$("jpeg-quality").value+"%";});
$("jpeg-quality").addEventListener("change",()=>chrome.storage.sync.set({jpegQuality:Number($("jpeg-quality").value)},()=>{if(chrome.runtime.lastError)setStatus("JPEG quality preference could not be saved.");}));

function setStatus(message){statusEl.textContent=message;}
function syncOverlaySize(){if(!canvas.width||!canvas.height)return;overlay.width=canvas.width;overlay.height=canvas.height;const r=canvas.getBoundingClientRect();overlay.style.width=r.width+"px";overlay.style.height=r.height+"px";overlay.style.left=canvas.offsetLeft+"px";overlay.style.top=canvas.offsetTop+"px";}
function renderAnnotations(){if(!canvas.width)return;if(overlay.width!==canvas.width||overlay.height!==canvas.height)syncOverlaySize();overlayCtx.clearRect(0,0,overlay.width,overlay.height);for(const item of annotationStore.list()){if(item.hidden)continue;const c=overlayCtx,x=Number(item.x)||0,y=Number(item.y)||0,w=Math.max(1,Number(item.width)||1),h=Math.max(1,Number(item.height)||1);c.save();c.globalAlpha=Number.isFinite(item.opacity)?item.opacity:1;c.strokeStyle=item.color||"#7657f6";c.fillStyle=item.color||"#7657f6";c.lineWidth=Math.max(1,Number(item.strokeWidth)||3);c.lineCap="round";if(item.type==="text"){const z=Number(item.size)||28;c.font=(item.style||"normal")+" "+z+"px sans-serif";c.textBaseline="top";(item.text||"").split("\n").forEach((line,i)=>c.fillText(line,x,y+i*z*1.25));}else if(item.type==="number"){const r=Number(item.radius)||18;c.beginPath();c.arc(x+r,y+r,r,0,Math.PI*2);c.fill();c.fillStyle="#fff";c.font="bold "+Math.max(14,r)+"px sans-serif";c.textAlign="center";c.textBaseline="middle";c.fillText(String(item.number||1),x+r,y+r);}else if(item.type==="rect")c.strokeRect(x,y,w,h);else if(item.type==="ellipse"){c.beginPath();c.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);c.stroke();}else if(["line","arrow","underline"].includes(item.type)){c.beginPath();c.moveTo(x,y);c.lineTo(x+w,item.type==="underline"?y+h:y+h);c.stroke();if(item.type==="arrow"){const a=Math.atan2(h,w),n=Math.max(10,c.lineWidth*3);c.beginPath();c.moveTo(x+w,y+h);c.lineTo(x+w-n*Math.cos(a-.5),y+h-n*Math.sin(a-.5));c.moveTo(x+w,y+h);c.lineTo(x+w-n*Math.cos(a+.5),y+h-n*Math.sin(a+.5));c.stroke();}}if(annotationStore.selectedIds.includes(item.id)){c.setLineDash([5,4]);c.strokeStyle="#5b5ce2";c.lineWidth=2;c.strokeRect(x-5,y-5,w+10,h+10);c.setLineDash([]);c.fillStyle="#fff";c.fillRect(x+w+1,y+h+1,9,9);c.strokeStyle="#5b5ce2";c.strokeRect(x+w+1,y+h+1,9,9);}c.restore();}}
function compositeCanvas(){const out=document.createElement("canvas");out.width=canvas.width;out.height=canvas.height;const c=out.getContext("2d");c.drawImage(canvas,0,0);if(overlay.width) c.drawImage(overlay,0,0);return out;}
const formatTrigger=$("format-trigger"),formatMenu=$("format-menu"),formatLabel=$("format-label");
function closeFormatMenu(){formatMenu.hidden=true;formatTrigger.setAttribute("aria-expanded","false");}
formatTrigger.addEventListener("click",()=>{const open=formatMenu.hidden;formatMenu.hidden=!open;formatTrigger.setAttribute("aria-expanded",String(open));});
formatMenu.querySelectorAll("[data-format]").forEach(option=>option.addEventListener("click",()=>{
 const value=option.dataset.format;formatSelect.value=value;formatLabel.textContent=value==="pdf"?"PDF document":value==="png"?"PNG image":"JPEG image";formatLabel.dataset.formatLabel=value.toUpperCase();
 formatMenu.querySelectorAll("[role=option]").forEach(item=>item.setAttribute("aria-selected",String(item===option)));closeFormatMenu();
}));
document.addEventListener("click",e=>{if(!e.target.closest("#format-select"))closeFormatMenu();});
document.addEventListener("keydown",e=>{
 if(e.target&&(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||e.target.isContentEditable))return;
 if((e.key==="Delete"||e.key==="Backspace")&&annotationStore.selectedIds.length){e.preventDefault();annotationStore.removeMany(annotationStore.selectedIds);renderAnnotations();snapshot();setStatus("Selected annotations deleted.");return;}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="d"&&annotationStore.selectedIds.length){e.preventDefault();annotationStore.duplicateMany(annotationStore.selectedIds);renderAnnotations();snapshot();return;}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="c"&&annotationStore.selectedIds.length){annotationStore.copy();return;}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="v"&&annotationStore.clipboard.length){e.preventDefault();annotationStore.paste();renderAnnotations();snapshot();return;}
 if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key)&&annotationStore.selectedIds.length){e.preventDefault();const step=e.shiftKey?10:1,dx=(e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:0)*step,dy=(e.key==="ArrowUp"?-1:e.key==="ArrowDown"?1:0)*step;annotationStore.moveMany(annotationStore.selectedIds,dx,dy);renderAnnotations();snapshot();return;}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&annotationStore.undo()){e.preventDefault();renderAnnotations();snapshot();return;}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="y"&&annotationStore.redo()){e.preventDefault();renderAnnotations();snapshot();return;}
if(e.key==="Escape")closeFormatMenu();});
document.querySelectorAll("[data-filter]").forEach(button=>button.addEventListener("click",()=>{
 if(!canvas.width)return;
 if(button.dataset.filter==="none"){
  if(lookBase){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(lookBase,0,0);lookBase=null;}
  document.querySelectorAll("[data-filter]").forEach(item=>item.classList.toggle("active",item===button));
  snapshot(false);setStatus("Original look restored.");return;
 }
 if(!lookBase){lookBase=document.createElement("canvas");lookBase.width=canvas.width;lookBase.height=canvas.height;lookBase.getContext("2d").drawImage(canvas,0,0);}
 ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();ctx.filter=button.dataset.filter;ctx.drawImage(lookBase,0,0);ctx.restore();
 document.querySelectorAll("[data-filter]").forEach(item=>item.classList.toggle("active",item===button));
 snapshot(false);setStatus("Applied "+button.textContent+" look.");
}));

function snapshot(resetLook=true){
 if(!canvas.width||!canvas.height)return;
 if(resetLook)lookBase=null;
 history=history.slice(0,historyIndex+1);history.push(canvas.toDataURL("image/png"));
 if(history.length>15)history.shift();historyIndex=history.length-1;syncHistory();
}
function syncHistory(){undoButton.disabled=historyIndex<=0;redoButton.disabled=historyIndex>=history.length-1;}
function restore(index){
 if(index<0||index>=history.length)return;const image=new Image();
 image.onload=()=>{canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;ctx.drawImage(image,0,0);syncOverlaySize();renderAnnotations();historyIndex=index;cropRect=null;lookBase=null;document.querySelectorAll("[data-filter]").forEach(item=>item.classList.toggle("active",item.dataset.filter==="none"));syncHistory();};
 image.src=history[index];
}
function setTool(next){
 if(cropRect&&baseImage)ctx.putImageData(baseImage,0,0);baseImage=null;cropDrag=null;
 tool=next;if(tool!=="select"){annotationStore.clearSelection();renderAnnotations();}document.querySelectorAll("[data-tool]").forEach(b=>b.classList.toggle("active",b.dataset.tool===tool));
 cropRect=null;
 setStatus(({blur:"Drag over the area to blur. Adjust blur strength in the left panel.",pixelate:"Drag over an area to pixelate sensitive details.",crop:"Drag to create a crop. Move it or adjust its corner handles, then apply.",text:"Click existing text to move it, or click an empty area to add text.",underline:"Drag to underline an important detail.",number:"Click to add a numbered marker. Select the tool again for the next number."})[tool]||"Selected "+tool+".");
}
document.querySelectorAll("[data-tool]").forEach(b=>b.addEventListener("click",()=>setTool(b.dataset.tool)));
undoButton.addEventListener("click",()=>restore(historyIndex-1));redoButton.addEventListener("click",()=>restore(historyIndex+1));
$("size").addEventListener("input",()=> $("size-value").textContent=sizeInput.value+" px");
blurInput.addEventListener("input",()=> $("blur-value").textContent=blurInput.value+" px");
function point(e){const r=canvas.getBoundingClientRect();return{x:Math.max(0,Math.min(canvas.width,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-r.top)*canvas.height/r.height))};}
function normalized(a,b){return{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)};}
function drawArrow(a,b){const angle=Math.atan2(b.y-a.y,b.x-a.x),head=Math.max(12,Number(sizeInput.value)*3);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-head*Math.cos(angle-Math.PI/6),b.y-head*Math.sin(angle-Math.PI/6));ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-head*Math.cos(angle+Math.PI/6),b.y-head*Math.sin(angle+Math.PI/6));ctx.stroke();}
function drawShape(a,b){
 const width=Math.max(2,Math.abs(b.x-a.x)),height=Math.max(2,Math.abs(b.y-a.y)),cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
 ctx.save();ctx.strokeStyle=colorInput.value;ctx.fillStyle=colorInput.value;ctx.lineWidth=Number(sizeInput.value);ctx.lineCap="round";ctx.lineJoin="round";
 const polygon=points=>{ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);points.slice(1).forEach(p=>ctx.lineTo(p[0],p[1]));ctx.closePath();ctx.stroke();};
 if(tool==="arrow")drawArrow(a,b);
 else if(tool==="line"){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
 else if(tool==="rect"){const r=normalized(a,b);ctx.strokeRect(r.x,r.y,r.w,r.h);}
 else if(tool==="ellipse"){ctx.beginPath();ctx.ellipse(cx,cy,width/2,height/2,0,0,Math.PI*2);ctx.stroke();}
 else if(tool==="underline"){ctx.beginPath();ctx.moveTo(a.x,b.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
 else if(tool==="dashed"||tool==="dotted"){ctx.setLineDash(tool==="dashed"?[12,7]:[2,7]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);}
 else if(tool==="doubleArrow"){drawArrow(a,b);drawArrow(b,a);}
 else if(tool==="triangle")polygon([[cx,a.y],[b.x,b.y],[a.x,b.y]]);
 else if(tool==="diamond")polygon([[cx,a.y],[b.x,cy],[cx,b.y],[a.x,cy]]);
 else if(tool==="star"){
  const points=[];for(let i=0;i<10;i++){const radius=i%2?Math.min(width,height)*.22:Math.min(width,height)*.48;const angle=-Math.PI/2+i*Math.PI/5;points.push([cx+Math.cos(angle)*radius,cy+Math.sin(angle)*radius]);}polygon(points);
 }
 else if(tool==="check"){ctx.beginPath();ctx.moveTo(a.x,a.y+height*.52);ctx.lineTo(a.x+width*.38,b.y);ctx.lineTo(b.x,b.y-height*.9);ctx.stroke();}
 else if(tool==="cross"){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.moveTo(b.x,a.y);ctx.lineTo(a.x,b.y);ctx.stroke();}
 else if(tool==="speech"){
  const r=normalized(a,b),tail=Math.min(18,r.w*.18);ctx.beginPath();ctx.moveTo(r.x+8,r.y);ctx.lineTo(r.x+r.w-8,r.y);ctx.quadraticCurveTo(r.x+r.w,r.y,r.x+r.w,r.y+8);ctx.lineTo(r.x+r.w,r.y+r.h-12);ctx.quadraticCurveTo(r.x+r.w,r.y+r.h,r.x+r.w-10,r.y+r.h);ctx.lineTo(r.x+tail+8,r.y+r.h);ctx.lineTo(r.x+tail,r.y+r.h+tail);ctx.lineTo(r.x+tail-2,r.y+r.h);ctx.lineTo(r.x+8,r.y+r.h);ctx.quadraticCurveTo(r.x,r.y+r.h,r.x,r.y+r.h-8);ctx.lineTo(r.x,r.y+8);ctx.quadraticCurveTo(r.x,r.y,r.x+8,r.y);ctx.stroke();
 }
 else if(tool==="cloud"){
  const r=normalized(a,b),x=r.x,y=r.y,w=r.w,h=r.h;ctx.beginPath();ctx.moveTo(x+w*.22,y+h*.78);ctx.bezierCurveTo(x-w*.02,y+h*.78,x-w*.04,y+h*.42,x+w*.2,y+h*.36);ctx.bezierCurveTo(x+w*.22,y+h*.08,x+w*.52,y+h*.02,x+w*.62,y+h*.25);ctx.bezierCurveTo(x+w*.9,y+h*.12,x+w*1.08,y+h*.38,x+w*.88,y+h*.58);ctx.bezierCurveTo(x+w*1.02,y+h*.88,x+w*.76,y+h*.98,x+w*.58,y+h*.82);ctx.bezierCurveTo(x+w*.42,y+h*1.02,x+w*.2,y+h*.95,x+w*.22,y+h*.78);ctx.stroke();
 }
 ctx.restore();
}
function drawCropOverlay(){
 if(!baseImage||!cropRect)return;ctx.putImageData(baseImage,0,0);
 const r=cropRect;ctx.save();ctx.fillStyle="rgba(13,18,35,.48)";
 ctx.fillRect(0,0,canvas.width,r.y);ctx.fillRect(0,r.y,r.x,r.h);ctx.fillRect(r.x+r.w,r.y,canvas.width-r.x-r.w,r.h);ctx.fillRect(0,r.y+r.h,canvas.width,canvas.height-r.y-r.h);
 ctx.strokeStyle="#fff";ctx.lineWidth=Math.max(2,canvas.width/1200);ctx.setLineDash([8,5]);ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.setLineDash([]);
 const hs= Math.max(8,canvas.width/150);ctx.fillStyle="#fff";ctx.strokeStyle="#514fe5";ctx.lineWidth=2;
 [[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h]].forEach(([x,y])=>{ctx.fillRect(x-hs/2,y-hs/2,hs,hs);ctx.strokeRect(x-hs/2,y-hs/2,hs,hs);});ctx.restore();
}
function cropHit(p){
 if(!cropRect)return null;const r=cropRect,t=Math.max(12,canvas.width/90);
 for(const [name,x,y] of [["nw",r.x,r.y],["ne",r.x+r.w,r.y],["sw",r.x,r.y+r.h],["se",r.x+r.w,r.y+r.h]])if(Math.abs(p.x-x)<t&&Math.abs(p.y-y)<t)return name;
 if(p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h)return "move";return null;
}
function showModal(id){$(id).hidden=false;const focus=$(id).querySelector("textarea,input,select");if(focus)focus.focus();}
function closeModal(id){$(id).hidden=true;}
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>closeModal(b.dataset.close)));
function applyBlur(r){
 const radius=Number(blurInput.value),source=document.createElement("canvas");source.width=canvas.width;source.height=canvas.height;source.getContext("2d").putImageData(baseImage,0,0);
 ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();ctx.filter="blur("+radius+"px)";ctx.drawImage(source,0,0);ctx.restore();
}
function applyPixelate(r){
 const block=Math.max(5,Math.round(Number(blurInput.value)*1.5)),small=document.createElement("canvas");
 small.width=Math.max(1,Math.ceil(r.w/block));small.height=Math.max(1,Math.ceil(r.h/block));
 const sc=small.getContext("2d");sc.imageSmoothingEnabled=true;sc.drawImage(canvas,r.x,r.y,r.w,r.h,0,0,small.width,small.height);
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(small,0,0,small.width,small.height,r.x,r.y,r.w,r.h);ctx.restore();
}
canvas.addEventListener("pointerdown",e=>{
 if(!canvas.width)return;const p=point(e);
 if(tool==="select"){const hit=annotationStore.hitTest(p.x,p.y);if(hit){if(e.shiftKey){const ids=annotationStore.selectedIds.includes(hit.id)?annotationStore.selectedIds.filter(id=>id!==hit.id):[...annotationStore.selectedIds,hit.id];annotationStore.selectMany(ids);}else if(!annotationStore.selectedIds.includes(hit.id))annotationStore.select(hit.id);const selected=annotationStore.selectedItems(),item=annotationStore.get(hit.id),resize=Math.abs(p.x-(item.x+item.width))<12&&Math.abs(p.y-(item.y+item.height))<12;annotationDrag={ids:selected.map(value=>value.id),id:hit.id,point:p,origin:{x:item.x,y:item.y,width:item.width,height:item.height},resize,last:p};if(!item.locked)annotationStore.beginTransaction();drawing=true;canvas.setPointerCapture(e.pointerId);}else{annotationStore.clearSelection();}renderAnnotations();return;}
 if(tool==="text"){
  if(activeText&&p.x>=activeText.x-8&&p.x<=activeText.x+activeText.width+8&&p.y>=activeText.y-8&&p.y<=activeText.y+activeText.height+8){
   textDrag={point:p,origin:{x:activeText.x,y:activeText.y}};drawing=true;canvas.setPointerCapture(e.pointerId);return;
  }
  textPoint=p;$("annotation-text").value="";$("modal-font-size").value=$("font-size").value;$("modal-text-color").value=colorInput.value;showModal("text-modal");return;
 }
 if(tool==="number"){const r=Math.max(15,Number(sizeInput.value)*3);annotationStore.add({type:"number",x:p.x-r,y:p.y-r,width:r*2,height:r*2,radius:r,number:markerCount++,color:colorInput.value});renderAnnotations();snapshot();setStatus("Numbered marker added. Use Select to move it.");return;}
 if(tool==="crop"){
  baseImage=ctx.getImageData(0,0,canvas.width,canvas.height);cropRect={x:p.x,y:p.y,w:0,h:0};cropDrag={kind:"new",point:p};
  drawing=true;canvas.setPointerCapture(e.pointerId);drawCropOverlay();return;
 }
 start=p;last=p;drawing=true;canvas.setPointerCapture(e.pointerId);baseImage=ctx.getImageData(0,0,canvas.width,canvas.height);
});
canvas.addEventListener("pointermove",e=>{
 if(!drawing)return;const p=point(e);
 if(tool==="select"&&annotationDrag){const dx=p.x-annotationDrag.point.x,dy=p.y-annotationDrag.point.y;if(annotationDrag.resize){const item=annotationStore.get(annotationDrag.id);if(item&&!item.locked)annotationStore.updateTransient(item.id,{width:Math.max(8,annotationDrag.origin.width+dx),height:Math.max(8,annotationDrag.origin.height+dy)});}else{annotationStore.moveManyTransient(annotationDrag.ids,p.x-annotationDrag.last.x,p.y-annotationDrag.last.y);}annotationDrag.last=p;renderAnnotations();return;}
 if(tool==="text"&&textDrag&&activeText&&baseImage){ctx.putImageData(baseImage,0,0);activeText.x=Math.max(0,Math.min(canvas.width-activeText.width,textDrag.origin.x+p.x-textDrag.point.x));activeText.y=Math.max(0,Math.min(canvas.height-activeText.height,textDrag.origin.y+p.y-textDrag.point.y));drawActiveText();return;}
 if(tool==="crop"&&cropDrag){
  const d=cropDrag,dx=p.x-d.point.x,dy=p.y-d.point.y,r=d.original||{x:d.point.x,y:d.point.y,w:0,h:0};
  if(d.kind==="new")cropRect=normalized(d.point,p);
  else if(d.kind==="move")cropRect={...r,x:Math.max(0,Math.min(canvas.width-r.w,r.x+dx)),y:Math.max(0,Math.min(canvas.height-r.h,r.y+dy))};
  else{let x1=r.x,y1=r.y,x2=r.x+r.w,y2=r.y+r.h;if(d.kind.includes("w"))x1=Math.max(0,Math.min(x2-2,x1+dx));if(d.kind.includes("e"))x2=Math.max(x1+2,Math.min(canvas.width,x2+dx));if(d.kind.includes("n"))y1=Math.max(0,Math.min(y2-2,y1+dy));if(d.kind.includes("s"))y2=Math.max(y1+2,Math.min(canvas.height,y2+dy));cropRect={x:x1,y:y1,w:x2-x1,h:y2-y1};}
  drawCropOverlay();return;
 }
 if(tool==="pen"||tool==="highlight"){
  ctx.strokeStyle=colorInput.value;ctx.globalAlpha=tool==="highlight"?.28:1;ctx.lineWidth=tool==="highlight"?Number(sizeInput.value)*4:Number(sizeInput.value);ctx.lineCap="round";ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();ctx.globalAlpha=1;last=p;
 }else if(["arrow","line","rect","ellipse","underline","dashed","dotted","doubleArrow","triangle","diamond","star","check","cross","speech","cloud"].includes(tool)){
  ctx.putImageData(baseImage,0,0);drawShape(start,p);
 }else if(tool==="blur"||tool==="pixelate"){
  ctx.putImageData(baseImage,0,0);const r=normalized(start,p);ctx.fillStyle="rgba(91,92,226,.20)";ctx.fillRect(r.x,r.y,r.w,r.h);ctx.strokeStyle="#5b5ce2";ctx.setLineDash([6,4]);ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.setLineDash([]);
 }
});
function finishPointer(e){
 if(!drawing)return;drawing=false;const end=point(e);
 if(tool==="select"&&annotationDrag){annotationStore.commitTransaction();annotationDrag=null;renderAnnotations();setStatus("Annotation updated. You can undo this change.");return;}
 if(tool==="text"&&textDrag){snapshot();textDrag=null;setStatus("Text moved. You can undo this change.");return;}
 if(tool==="crop"){cropDrag=null;if(cropRect&&cropRect.w>=3&&cropRect.h>=3){const r=cropRect,x=Math.max(0,Math.round(r.x)),y=Math.max(0,Math.round(r.y)),w=Math.min(canvas.width-x,Math.round(r.w)),h=Math.min(canvas.height-y,Math.round(r.h));const data=ctx.getImageData(x,y,w,h);canvas.width=w;canvas.height=h;ctx.putImageData(data,0,0);snapshot();setStatus("Crop applied. You can undo it at any time.");}else if(baseImage){ctx.putImageData(baseImage,0,0);setStatus("Drag across a larger area to crop.");}cropRect=null;baseImage=null;return;}
 if(["arrow","line","rect","ellipse","underline"].includes(tool)){const r=normalized(start,end);if(r.w>2||r.h>2){annotationStore.add({type:tool,x:r.x,y:r.y,width:Math.max(2,r.w),height:Math.max(2,r.h),color:colorInput.value,strokeWidth:Number(sizeInput.value),opacity:1});renderAnnotations();}else{ctx.putImageData(baseImage,0,0);}}
 if(tool==="blur"||tool==="pixelate"){ctx.putImageData(baseImage,0,0);const r=normalized(start,end);if(r.w>3&&r.h>3){if(tool==="blur")applyBlur(r);else applyPixelate(r);}}
 if(tool==="pen"||tool==="highlight"||["arrow","line","rect","ellipse","underline","dashed","dotted","doubleArrow","triangle","diamond","star","check","cross","speech","cloud","blur","pixelate"].includes(tool))snapshot();
 start=null;last=null;baseImage=null;
}
canvas.addEventListener("pointerup",finishPointer);window.addEventListener("resize",()=>{syncOverlaySize();renderAnnotations();});canvas.addEventListener("pointercancel",()=>{if(annotationDrag){annotationStore.cancelTransaction();annotationDrag=null;renderAnnotations();}if(baseImage)ctx.putImageData(baseImage,0,0);drawing=false;start=null;cropDrag=null;cropRect=null;baseImage=null;});
function drawActiveText(){if(!activeText)return;}
function drawNumberMarker(p){
 const number=markerCount++,radius=Math.max(15,Number(sizeInput.value)*3);
 ctx.save();ctx.fillStyle=colorInput.value;ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.fill();
 ctx.fillStyle="#fff";ctx.font="bold "+Math.max(14,radius)+"px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(String(number),p.x,p.y);ctx.restore();
}
$("clear-text").addEventListener("click",()=>{$("annotation-text").value="";$("annotation-text").focus();});
$("apply-text").addEventListener("click",()=>{
 const value=$("annotation-text").value.trim();if(!value){$("annotation-text").focus();return;}
 const size=Math.max(8,Math.min(160,Number($("modal-font-size").value)||28)),style=$("text-style").value;
 baseImage=ctx.getImageData(0,0,canvas.width,canvas.height);
 ctx.save();ctx.font=style+" "+size+"px sans-serif";
 const lines=value.split("\n"),width=Math.max(...lines.map(line=>ctx.measureText(line).width)),height=lines.length*size*1.25;ctx.restore();
 activeText=null;
 annotationStore.add({type:"text",text:value,x:textPoint.x,y:textPoint.y,size,style,color:$("modal-text-color").value,width:Math.max(1,width),height:Math.max(1,height)});renderAnnotations();$("font-size").value=size;colorInput.value=$("modal-text-color").value;closeModal("text-modal");snapshot();setStatus("Text added. Select the Text tool and drag the text to reposition it.");
});
$("resize").addEventListener("click",()=>{
 if(!canvas.width)return;$("resize-width").value=canvas.width;$("resize-height").value=canvas.height;showModal("resize-modal");
});
$("resize-width").addEventListener("input",()=>{if($("keep-ratio").checked){const h=Math.round(Number($("resize-width").value)*canvas.height/canvas.width);$("resize-height").value=h;}});
$("resize-height").addEventListener("input",()=>{if($("keep-ratio").checked){const w=Math.round(Number($("resize-height").value)*canvas.width/canvas.height);$("resize-width").value=w;}});
$("apply-resize").addEventListener("click",()=>{
 const w=Number($("resize-width").value),h=Number($("resize-height").value);
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>16000||h>16000||w*h>30000000){setStatus("Choose valid dimensions. The result must be below 30 megapixels.");return;}
 const old=document.createElement("canvas");old.width=canvas.width;old.height=canvas.height;old.getContext("2d").drawImage(canvas,0,0);
 canvas.width=w;canvas.height=h;ctx.drawImage(old,0,0,w,h);closeModal("resize-modal");snapshot();setStatus("Screenshot resized to "+w+" × "+h+" pixels.");
});
function transformImage(kind){
 if(!canvas.width)return;
 const old=document.createElement("canvas");old.width=canvas.width;old.height=canvas.height;old.getContext("2d").drawImage(canvas,0,0);
 if(kind==="rotate"||kind==="rotateRight"||kind==="rotate180"){
  const quarter=kind!=="rotate180";canvas.width=quarter?old.height:old.width;canvas.height=quarter?old.width:old.height;
  ctx.save();ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(kind==="rotate"?-Math.PI/2:kind==="rotateRight"?Math.PI/2:Math.PI);ctx.drawImage(old,-old.width/2,-old.height/2);ctx.restore();
 }else if(kind==="scale50"||kind==="scale125"||kind==="scale200"){
  const factor=kind==="scale50"?.5:kind==="scale125"?1.25:2,w=Math.round(old.width*factor),h=Math.round(old.height*factor);
  if(w*h>30000000){setStatus("That scale would exceed the 30-megapixel editing limit.");return;}
  canvas.width=w;canvas.height=h;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";ctx.drawImage(old,0,0,w,h);
 }else{
  ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();ctx.translate(kind==="h"?canvas.width:0,kind==="v"?canvas.height:0);ctx.scale(kind==="h"?-1:1,kind==="v"?-1:1);ctx.drawImage(old,0,0);ctx.restore();
 }
 snapshot();
 const labels={rotate:"Rotated 90° counter-clockwise.",rotateRight:"Rotated 90° clockwise.",rotate180:"Rotated 180°.",h:"Flipped horizontally.",v:"Flipped vertically.",scale50:"Scaled to 50%.",scale125:"Scaled to 125%.",scale200:"Scaled to 200%."};
 setStatus(labels[kind]);
}
$("rotate-left").addEventListener("click",()=>transformImage("rotate"));
$("rotate-right").addEventListener("click",()=>transformImage("rotateRight"));
$("rotate-180").addEventListener("click",()=>transformImage("rotate180"));
$("scale-50").addEventListener("click",()=>transformImage("scale50"));
$("scale-125").addEventListener("click",()=>transformImage("scale125"));
$("scale-200").addEventListener("click",()=>transformImage("scale200"));
$("flip-horizontal").addEventListener("click",()=>transformImage("h"));$("flip-vertical").addEventListener("click",()=>transformImage("v"));
document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();restore(historyIndex+(e.shiftKey?1:-1));}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="y"){e.preventDefault();restore(historyIndex+1);}else if(e.key==="Escape"){["text-modal","resize-modal"].forEach(closeModal);if(cropRect){if(baseImage)ctx.putImageData(baseImage,0,0);cropRect=null;baseImage=null;cropDrag=null;}}});
async function persistCurrentCapture(){
 if(!canvas.width||!canvas.height)return;
 const image=await new Promise((resolve,reject)=>compositeCanvas().toBlob(blob=>blob?resolve(blob):reject(new Error("Could not save this capture locally.")),"image/png"));
 const thumb=document.createElement("canvas"),scale=Math.min(1,480/canvas.width,300/canvas.height);
 thumb.width=Math.max(1,Math.round(canvas.width*scale));thumb.height=Math.max(1,Math.round(canvas.height*scale));
 thumb.getContext("2d").drawImage(compositeCanvas(),0,0,thumb.width,thumb.height);
 const thumbnail=await new Promise((resolve,reject)=>thumb.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not create a history thumbnail.")),"image/jpeg",.78));
 historyRecordId=await ZenvoraHistory.save({id:historyRecordId||undefined,title:activeCapture?.title||"Zenvora capture",image,thumbnail,width:canvas.width,height:canvas.height,format:formatSelect.value});
 activeCapture={...(activeCapture||{}),historyId:historyRecordId};
}
function loadCapture(payload){
 activeCapture=payload;
 const initialFormat=["pdf","png","jpeg"].includes(payload.format)?payload.format:"pdf";
 formatSelect.value=initialFormat;
 formatLabel.textContent=initialFormat==="pdf"?"PDF document":initialFormat==="png"?"PNG image":"JPEG image";formatLabel.dataset.formatLabel=initialFormat.toUpperCase();
 formatMenu.querySelectorAll("[role=option]").forEach(option=>option.setAttribute("aria-selected",String(option.dataset.format===initialFormat)));
 const sources=payload.images||[];if(!sources.length){setStatus("No screenshot data was received.");return;}
 Promise.all(sources.map(async item=>{const source=typeof item==="string"?item:item.img;const image=new Image();image.src=source;await image.decode();if(typeof item==="string")return image;
  const rect=item.rect,scale=rect.dpr||1,crop=document.createElement("canvas");crop.width=Math.round(rect.width*scale);crop.height=Math.round(rect.height*scale);
  crop.getContext("2d").drawImage(image,Math.round(rect.x*scale),Math.round(rect.y*scale),crop.width,crop.height,0,0,crop.width,crop.height);return crop;
 })).then(async items=>{
  const sourceWidth=Math.max(...items.map(i=>i.width)),sourceHeight=items.reduce((sum,i)=>sum+i.height,0);
  const maxPixels=30000000,scale=Math.min(1,Math.sqrt(maxPixels/(sourceWidth*sourceHeight)));
  const width=Math.max(1,Math.round(sourceWidth*scale)),height=Math.max(1,Math.round(sourceHeight*scale));
  canvas.width=width;canvas.height=height;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  let y=0;for(const image of items){const frameHeight=Math.round(image.height*scale);ctx.drawImage(image,0,0,image.width,image.height,0,y,width,frameHeight);y+=frameHeight;}
  history=[];historyIndex=-1;annotationStore.clear();syncOverlaySize();renderAnnotations();snapshot();setStatus(scale<1?"Capture ready. It was automatically scaled to fit the editor's 30-megapixel limit.":"Capture ready. Annotate, crop, blur, pixelate or transform your screenshot.");if(!payload.historyId){try{await persistCurrentCapture();setStatus(scale<1?"Capture ready, scaled for editing, and saved to local history.":"Capture ready and saved to local history.");}catch(error){setStatus("Capture ready, but local history could not be saved: "+(error.message||"storage unavailable"));}}
 }).catch(error=>setStatus(error.message||"The screenshot could not be loaded."));
}
const historyId=new URLSearchParams(location.search).get("historyId");
if(historyId){
 ZenvoraHistory.get(historyId).then(record=>{
  if(!record){setStatus("This saved capture no longer exists.");return;}
  historyRecordId=record.id;const url=URL.createObjectURL(record.image);
  loadCapture({images:[url],title:record.title,format:record.format,historyId:record.id});
 }).catch(error=>setStatus(error.message||"Could not open this saved capture."));
}else{
 chrome.runtime.onMessage.addListener(message=>{if(message.type==="EDITOR_INIT")loadCapture(message);});
 chrome.runtime.sendMessage({type:"EDITOR_READY"},response=>{if(chrome.runtime.lastError){setStatus("Waiting for capture data…");return;}if(response?.capture)loadCapture(response.capture);});
}
function resolveExportFilename(pageTitle){
 const now=new Date();
 const pad=value=>String(value).padStart(2,"0");
 const date=[now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join("-");
 const time=[pad(now.getHours()),pad(now.getMinutes()),pad(now.getSeconds())].join("-");
 const entered=$("filename-template").value.trim();
 const base=(entered||pageTitle||"Zenvora-capture").replace(/[<>:"/\\|?*\u0000-\u001F]/g,"").replace(/[. ]+$/g,"").trim().replace(/\s+/g,"-").slice(0,70)||"capture";
 return base+"_"+date+"_"+time;
}
function canvasToDataUrlAsync(sourceCanvas,mime,quality){
 return new Promise((resolve,reject)=>{
  sourceCanvas.toBlob(blob=>{
   if(!blob){reject(new Error("The screenshot could not be prepared for export."));return;}
   const reader=new FileReader();
   reader.onerror=()=>reject(new Error("The screenshot could not be encoded for export."));
   reader.onload=()=>resolve(reader.result);
   reader.readAsDataURL(blob);
  },mime,quality);
 });
}
exportButton.addEventListener("click",async()=>{
 if(!canvas.width){setStatus("There is no screenshot to export.");return;}
 exportButton.disabled=true;
 const originalLabel=exportButton.textContent;
 exportButton.textContent="Preparing export…";
 setStatus("Preparing your file. Large screenshots may take a little longer.");
 const format=formatSelect.value,quality=Number($("jpeg-quality").value)/100;
 const mime=format==="jpeg"?"image/jpeg":"image/png";
 try{
  const [image]=await Promise.all([
   canvasToDataUrlAsync(compositeCanvas(),mime,quality),
   persistCurrentCapture().catch(error=>{setStatus("Export continues, but history could not be updated: "+error.message);})
  ]);
  const title=resolveExportFilename(activeCapture?.title||"Zenvora-capture");
  chrome.runtime.sendMessage({type:"EDITOR_EXPORT",image,format,title,jpegQuality:quality},response=>{
   if(chrome.runtime.lastError||!response?.ok){
    exportButton.disabled=false;exportButton.textContent=originalLabel;
    setStatus(response?.error||"Export could not be started.");
    return;
   }
   exportButton.textContent="Exporting…";
   setStatus("Exporting your file. This button will update when the download is ready.");
  });
 }catch(error){
  exportButton.disabled=false;exportButton.textContent=originalLabel;
  setStatus(error instanceof Error?error.message:"Export could not be prepared.");
 }
});
chrome.runtime.onMessage.addListener(message=>{
 if(message.type==="DOWNLOAD_COMPLETE"){
  exportButton.disabled=false;exportButton.textContent="Export capture";
  setStatus("Your file is ready in Downloads.");
 }
 if(message.type==="EXPORT_ERROR"||message.type==="CAPTURE_ERROR"){
  exportButton.disabled=false;exportButton.textContent="Export capture";
  setStatus(message.message||"The export failed.");
 }
});
copyButton.addEventListener("click",async()=>{
 if(!canvas.width){setStatus("There is no screenshot to copy.");return;}copyButton.disabled=true;
 try{const blob=await new Promise((resolve,reject)=>compositeCanvas().toBlob(v=>v?resolve(v):reject(new Error("Could not prepare image.")),"image/png"));await navigator.clipboard.write([new ClipboardItem({"image/png":blob})]);setStatus("Edited screenshot copied to clipboard.");}
 catch(error){setStatus(error instanceof Error?error.message:"Clipboard access is unavailable.");}finally{copyButton.disabled=false;}
});
