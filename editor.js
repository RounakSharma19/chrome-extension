const canvas=document.getElementById("canvas");
const ctx=canvas.getContext("2d",{willReadFrequently:true});
const statusEl=document.getElementById("editor-status");
const undoButton=document.getElementById("undo");
const redoButton=document.getElementById("redo");
const exportButton=document.getElementById("export");
const copyButton=document.getElementById("copy");
const formatSelect=document.getElementById("format");
const colorInput=document.getElementById("color");
const sizeInput=document.getElementById("size");
let tool="pen",drawing=false,start=null,last=null,baseImage=null;
let history=[],historyIndex=-1,activeCapture=null;

function setStatus(message){statusEl.textContent=message;}
function snapshot(){
  if(!canvas.width||!canvas.height)return;
  const image=canvas.toDataURL("image/png");
  history=history.slice(0,historyIndex+1);history.push(image);
  if(history.length>10)history.shift();
  historyIndex=history.length-1;syncHistory();
}
function syncHistory(){undoButton.disabled=historyIndex<=0;redoButton.disabled=historyIndex>=history.length-1;}
function restore(index){if(index<0||index>=history.length)return;const image=new Image();image.onload=()=>{canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;ctx.drawImage(image,0,0);historyIndex=index;syncHistory();};image.src=history[index];}
function setTool(next){tool=next;document.querySelectorAll("[data-tool]").forEach(b=>b.classList.toggle("active",b.dataset.tool===tool));setStatus(tool==="blur"?"Drag over an area to blur it.":tool==="crop"?"Drag to choose the crop area, then confirm.":`Selected ${tool} tool.`);}
document.querySelectorAll("[data-tool]").forEach(b=>b.addEventListener("click",()=>setTool(b.dataset.tool)));
undoButton.addEventListener("click",()=>restore(historyIndex-1));
redoButton.addEventListener("click",()=>restore(historyIndex+1));
function point(event){const r=canvas.getBoundingClientRect();return{x:(event.clientX-r.left)*(canvas.width/r.width),y:(event.clientY-r.top)*(canvas.height/r.height)};}
function drawArrow(a,b){const angle=Math.atan2(b.y-a.y,b.x-a.x),head=Math.max(12,Number(sizeInput.value)*3);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-head*Math.cos(angle-Math.PI/6),b.y-head*Math.sin(angle-Math.PI/6));ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-head*Math.cos(angle+Math.PI/6),b.y-head*Math.sin(angle+Math.PI/6));ctx.stroke();}
function drawShape(a,b,preview=false){
  if(preview&&baseImage)ctx.putImageData(baseImage,0,0);
  ctx.strokeStyle=colorInput.value;ctx.fillStyle=colorInput.value;ctx.lineWidth=Number(sizeInput.value);ctx.lineCap="round";ctx.lineJoin="round";
  if(tool==="arrow"){drawArrow(a,b);return;}
  if(tool==="rect"){ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);return;}
  if(tool==="ellipse"){ctx.beginPath();ctx.ellipse((a.x+b.x)/2,(a.y+b.y)/2,Math.abs(b.x-a.x)/2,Math.abs(b.y-a.y)/2,0,0,Math.PI*2);ctx.stroke();}
}
function blurRegion(a,b){
  const x=Math.max(0,Math.min(a.x,b.x)),y=Math.max(0,Math.min(a.y,b.y));
  const w=Math.min(canvas.width-x,Math.abs(b.x-a.x)),h=Math.min(canvas.height-y,Math.abs(b.y-a.y));
  if(w<2||h<2)return;
  const temp=document.createElement("canvas");temp.width=Math.ceil(w);temp.height=Math.ceil(h);
  const tc=temp.getContext("2d");tc.drawImage(canvas,x,y,w,h,0,0,w,h);
  ctx.save();ctx.filter="blur(12px)";ctx.drawImage(temp,x,y,w,h);ctx.restore();
}
canvas.addEventListener("pointerdown",event=>{
  if(!canvas.width)return;
  const p=point(event);start=p;last=p;drawing=true;canvas.setPointerCapture(event.pointerId);
  if(tool==="text"){const value=prompt("Enter annotation text:");drawing=false;if(value){ctx.fillStyle=colorInput.value;ctx.font=`bold ${Math.max(14,Number(sizeInput.value)*4)}px sans-serif`;ctx.fillText(value,p.x,p.y);snapshot();}return;}
  baseImage=ctx.getImageData(0,0,canvas.width,canvas.height);
});
canvas.addEventListener("pointermove",event=>{
  if(!drawing||!start)return;const p=point(event);
  if(tool==="pen"||tool==="highlight"){
    ctx.strokeStyle=tool==="highlight"?colorInput.value+"66":colorInput.value;
    ctx.lineWidth=tool==="highlight"?Number(sizeInput.value)*4:Number(sizeInput.value);
    ctx.lineCap="round";ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();last=p;
  }else if(["arrow","rect","ellipse"].includes(tool)){drawShape(start,p,true);}
  else if(tool==="crop"){ctx.putImageData(baseImage,0,0);ctx.save();ctx.strokeStyle="#5b5ce2";ctx.lineWidth=2;ctx.setLineDash([7,5]);ctx.strokeRect(start.x,start.y,p.x-start.x,p.y-start.y);ctx.restore();}
  else if(tool==="blur"){ctx.putImageData(baseImage,0,0);ctx.save();ctx.fillStyle="#5b5ce255";ctx.fillRect(start.x,start.y,p.x-start.x,p.y-start.y);ctx.restore();}
});
canvas.addEventListener("pointerup",event=>{
  if(!drawing||!start)return;const end=point(event);drawing=false;
  if(["arrow","rect","ellipse"].includes(tool)){ctx.putImageData(baseImage,0,0);drawShape(start,end,false);}
  if(tool==="blur"){ctx.putImageData(baseImage,0,0);blurRegion(start,end);}
  if(tool==="crop"){
    ctx.putImageData(baseImage,0,0);
    const x=Math.max(0,Math.min(start.x,end.x)),y=Math.max(0,Math.min(start.y,end.y));
    const w=Math.min(canvas.width-x,Math.abs(end.x-start.x)),h=Math.min(canvas.height-y,Math.abs(end.y-start.y));
    if(w>2&&h>2&&confirm("Crop the screenshot to this selection?")){const data=ctx.getImageData(x,y,w,h);canvas.width=w;canvas.height=h;ctx.putImageData(data,0,0);}
    else ctx.putImageData(baseImage,0,0);
  }
  snapshot();start=null;last=null;baseImage=null;
});
canvas.addEventListener("pointercancel",()=>{if(baseImage)ctx.putImageData(baseImage,0,0);drawing=false;start=null;baseImage=null;});
function loadCapture(payload){
  activeCapture=payload;const sources=payload.images||[];
  if(!sources.length){setStatus("No screenshot data was received.");return;}
  Promise.all(sources.map(async item=>{
    const source=typeof item==="string"?item:item.img;
    const image=new Image();image.src=source;await image.decode();
    if(typeof item==="string")return image;
    const rect=item.rect,scale=rect.dpr||1;
    const crop=document.createElement("canvas");crop.width=Math.round(rect.width*scale);crop.height=Math.round(rect.height*scale);
    crop.getContext("2d").drawImage(image,Math.round(rect.x*scale),Math.round(rect.y*scale),crop.width,crop.height,0,0,crop.width,crop.height);
    return crop;
  })).then(items=>{
    const width=Math.max(...items.map(i=>i.width)),height=items.reduce((sum,i)=>sum+i.height,0);
    if(width*height>30000000)throw new Error("This capture is too large to edit safely. Try capturing a smaller region or the visible area.");
    canvas.width=width;canvas.height=height;let y=0;
    for(const image of items){ctx.drawImage(image,0,y);y+=image.height;}
    history=[];historyIndex=-1;snapshot();setStatus("Capture ready. Add annotations, crop or blur regions before exporting.");
  }).catch(error=>setStatus(error.message||"The screenshot could not be loaded."));
}
chrome.runtime.onMessage.addListener((message)=>{
  if(message.type==="EDITOR_INIT")loadCapture(message);
});
chrome.runtime.sendMessage({type:"EDITOR_READY"},response=>{
  if(chrome.runtime.lastError){setStatus("Waiting for capture data…");return;}
  if(response?.capture)loadCapture(response.capture);
});
exportButton.addEventListener("click",()=>{
  if(!canvas.width){setStatus("There is no screenshot to export.");return;}
  exportButton.disabled=true;setStatus("Preparing your edited export…");
  const mime=formatSelect.value==="jpeg"?"image/jpeg":"image/png";
  const image=canvas.toDataURL(mime,0.95);
  chrome.runtime.sendMessage({type:"EDITOR_EXPORT",image,format:formatSelect.value,title:activeCapture?.title||"PageSnap-capture"},response=>{
    exportButton.disabled=false;
    if(chrome.runtime.lastError||!response?.ok)setStatus(response?.error||"Export could not be started.");
    else setStatus("Export started. Check your Downloads folder.");
  });
});
copyButton.addEventListener("click",async()=>{if(!canvas.width){setStatus("There is no screenshot to copy.");return;}copyButton.disabled=true;try{const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("The edited image could not be prepared.")),"image/png"));await navigator.clipboard.write([new ClipboardItem({"image/png":blob})]);setStatus("Edited screenshot copied to the clipboard.");}catch(error){setStatus(error instanceof Error?error.message:"Clipboard access is unavailable.");}finally{copyButton.disabled=false;}});

document.getElementById("resize").addEventListener("click",()=>{
  if(!canvas.width)return;
  const width=Number(prompt("New width in pixels:",String(canvas.width)));
  if(!Number.isInteger(width)||width<1||width>16000){setStatus("Enter a width between 1 and 16000 pixels.");return;}
  const height=Number(prompt("New height in pixels:",String(canvas.height)));
  if(!Number.isInteger(height)||height<1||height>16000||width*height>30000000){setStatus("Enter a valid height; the resized image must stay below 30 megapixels.");return;}
  const source=document.createElement("canvas");source.width=canvas.width;source.height=canvas.height;source.getContext("2d").drawImage(canvas,0,0);
  canvas.width=width;canvas.height=height;ctx.drawImage(source,0,0,width,height);snapshot();setStatus("Screenshot resized.");
});
