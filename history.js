const grid=document.getElementById("captures"),statusEl=document.getElementById("status"),usageEl=document.getElementById("usage");
const formatBytes=bytes=>bytes<1024?bytes+" B":bytes<1048576?(bytes/1024).toFixed(1)+" KB":(bytes/1048576).toFixed(1)+" MB";
async function render(){
  grid.replaceChildren();statusEl.textContent=""; 
  try{
    const records=await ZenvoraHistory.list(),usage=await ZenvoraHistory.usage();
    let quotaText="";
    if(navigator.storage?.estimate){try{const estimate=await navigator.storage.estimate();if(estimate.quota)quotaText=" · "+formatBytes(estimate.usage||0)+" of "+formatBytes(estimate.quota)+" browser storage";}catch{}}
    usageEl.textContent=records.length+" captures · "+formatBytes(usage.bytes)+" in Zenvora history"+quotaText;
    if(!records.length){statusEl.textContent="No captures saved yet. Capture a page with Zenvora to see it here.";return;}
    for(const record of records){
      const card=document.createElement("article");card.className="capture";
      const image=document.createElement("img");image.alt="Screenshot preview";image.src=URL.createObjectURL(record.thumbnail||record.image);
      image.onload=()=>URL.revokeObjectURL(image.src);
      const body=document.createElement("div");body.className="body";
      const title=document.createElement("h2");title.textContent=record.title||"Untitled capture";
      const meta=document.createElement("div");meta.className="meta";meta.textContent=new Date(record.createdAt).toLocaleString()+" · "+record.width+" × "+record.height;
      const buttons=document.createElement("div");buttons.className="buttons";
      const open=document.createElement("button");open.textContent="Open in editor";open.addEventListener("click",()=>chrome.tabs.create({url:chrome.runtime.getURL("editor.html?historyId="+encodeURIComponent(record.id))}));
      const remove=document.createElement("button");remove.textContent="Delete";remove.addEventListener("click",async()=>{const confirmed=confirm("Permanently delete this saved screenshot? This action cannot be undone.");if(!confirmed)return;try{await ZenvoraHistory.remove(record.id);await render();}catch(error){statusEl.textContent=error.message||"Could not delete this capture.";}});
      buttons.append(open,remove);body.append(title,meta,buttons);card.append(image,body);grid.append(card);
    }
  }catch(error){statusEl.textContent=error.message||"Could not read local capture history.";}
}
document.getElementById("refresh").addEventListener("click",render);
document.getElementById("clear").addEventListener("click",async()=>{if(!confirm("Delete all saved captures from this browser? This cannot be undone."))return;try{await ZenvoraHistory.clear();await render();}catch(error){statusEl.textContent=error.message;}});
render();
