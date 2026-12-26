/* medias. — interface local */
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const paths = {
    library:'<path d="M4 5h4v14H4zM10 5h4v14h-4zM16 6l3-1 3 13-3 1z"/>',
    planned:'<path d="M6 3h12v18l-6-4-6 4z"/>',
    watched:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    folder:'<path d="M3 6h7l2 3h9v10H3z"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    back:'<path d="m15 5-7 7 7 7"/>',
    next:'<path d="m9 5 7 7-7 7"/>',
    sort:'<path d="M4 7h16M7 12h10M10 17h4"/>',
    grid:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
    list:'<path d="M4 6h16M4 12h16M4 18h16"/>',
    check:'<path d="m4 12 5 5L20 6"/>',
    grip:'<path d="M9 5v14M15 5v14"/>',
    edit:'<path d="m4 16 12-12 4 4L8 20H4zM13 7l4 4"/>',
    trash:'<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
    upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/>',
    settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>'
  };
  function icon(name) {
    const el=document.createElementNS("http://www.w3.org/2000/svg","svg");
    el.setAttribute("viewBox","0 0 24 24"); el.setAttribute("aria-hidden","true");
    el.innerHTML=paths[name] || ""; return el;
  }
  function el(tag,attrs={},...children) {
    const node=document.createElement(tag);
    for(const [key,value] of Object.entries(attrs)) {
      if(value==null) continue;
      if(key==="class") node.className=value;
      else if(key==="text") node.textContent=value;
      else if(key==="on") for(const [event,fn] of Object.entries(value)) node.addEventListener(event,fn);
      else if(key==="style") for(const [prop,v] of Object.entries(value)) node.style.setProperty(prop,v);
      else if(key in node && !key.startsWith("aria")) node[key]=value;
      else node.setAttribute(key,String(value));
    }
    for(const child of children.flat(Infinity)) if(child!=null) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    return node;
  }
  function button(label,fn,cls="secondary",symbol=null) {
    return el("button",{type:"button",class:cls,"aria-label":label,title:label,on:{click:()=>run(fn)}},symbol?icon(symbol):null,["icon-btn","nav-grip"].includes(cls)?null:label);
  }
  function toast(message) {
    const t=$("#toast"); t.textContent=message; t.classList.add("show");
    clearTimeout(toast.timer); toast.timer=setTimeout(()=>t.classList.remove("show"),2800);
  }
  function run(fn) { try { Promise.resolve(fn()).catch(e=>toast(e.message || "Ocorreu um erro.")); } catch(e) { toast(e.message || "Ocorreu um erro."); } }
  const tabs=[["all","Biblioteca","library"],["planned","Larps","planned"],["watched","Assistidas","watched"],["folders","Pastas","folder"]];
  const kinds=["Anime","Filme","Série","Livro","Outro"];
  const sorts=[["title","Nome A–Z"],["high","Maior nota"],["low","Menor nota"],["new","Mais recentes"]];
  let store,SQL, state={tab:"all",folder:0,query:"",kinds:new Set(),sort:"title",list:false,selected:new Set(),selecting:false,compact:false};
  const dialog=$("#dialog"), dc=$("#dialog-content");
  let shared=null;
  let imageURLs=new Map();
  const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
  let scene=null;
  function cancelScene() {
    if(!scene) return;
    for(const a of scene.animations) a.cancel();
    scene.layer.remove();scene=null;
  }
  function captureScene() {
    cancelScene();
    if(reduced()) return null;
    const layer=el("div",{class:"scene-snapshot","aria-hidden":"true",inert:true});
    for(const node of [$("#header"),$("#main")]) {
      const r=node.getBoundingClientRect(), clone=node.cloneNode(true);
      clone.removeAttribute("id");
      if(node.id==="header") clone.querySelector(".top").style.visibility="hidden";
      const css=getComputedStyle(node);
      Object.assign(clone.style,{position:"absolute",left:r.left+"px",top:r.top+"px",
        width:r.width+"px",height:r.height+"px",padding:css.padding,margin:"0"});
      layer.append(clone);
    }
    document.body.append(layer);
    return {layer,animations:[]};
  }
  function playScene(previous) {
    if(reduced()) return;
    if(!previous) previous={layer:el("div",{class:"scene-snapshot","aria-hidden":"true"}),animations:[]};
    scene=previous;
    if(previous.layer.isConnected) {
      previous.animations.push(previous.layer.animate([
        {opacity:1,transform:"perspective(1000px) rotateY(0deg)"},
        {opacity:0,transform:"perspective(1000px) rotateY(3deg)"}
      ],{duration:140,easing:"cubic-bezier(.42,0,.58,1)",fill:"both"}));
    }
    const delay=previous.layer.isConnected?155:0;
    const sections=[...$("#header").querySelectorAll(".heading,.sub,.toolbar"),
      ...$("#main").querySelectorAll(".filters,.section-head,.folder-row,.empty")];
    const tiles=[...$("#main").querySelectorAll(".card")].slice(0,12);
    const add=(node,wait,distance)=>previous.animations.push(node.animate([
      {opacity:0,transform:"translateY("+distance+"px)"},
      {opacity:1,transform:"translateY(0)"}
    ],{duration:240,delay:wait,easing:"cubic-bezier(.215,.61,.355,1)",fill:"both"}));
    sections.forEach((node,i)=>add(node,delay+Math.min(i,4)*30,14));
    tiles.forEach((node,i)=>add(node,delay+i*20,14));
    const current=previous;
    Promise.allSettled(previous.animations.map(a=>a.finished)).then(()=>{
      if(scene===current) cancelScene();
    });
  }
  function captureResults() {
    cancelScene();
    if(reduced()) return null;
    const node=$("#main .grid") || $("#main .empty");
    if(!node) return null;
    const r=node.getBoundingClientRect(), layer=el("div",{class:"results-snapshot","aria-hidden":"true",inert:true});
    Object.assign(layer.style,{left:r.left+"px",top:Math.max(0,r.top)+"px",width:r.width+"px",
      height:Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.top))+"px"});
    const clone=node.cloneNode(true);
    if(r.top<0) clone.style.transform="translateY("+r.top+"px)";
    layer.append(clone);document.body.append(layer);
    return {layer,animations:[]};
  }
  function playResults(previous) {
    if(!previous || reduced()) return;
    scene=previous;
    previous.animations.push(previous.layer.animate([{opacity:1},{opacity:0}],
      {duration:140,easing:"ease-in-out",fill:"both"}));
    const targets=[...$("#main").querySelectorAll(".card,.empty")].filter(n=>{
      const r=n.getBoundingClientRect();return r.bottom>0 && r.top<innerHeight;
    });
    targets.forEach((node,i)=>previous.animations.push(node.animate([
      {opacity:0,transform:"translateY(14px)"},{opacity:1,transform:"translateY(0)"}
    ],{duration:240,delay:155+Math.min(i,11)*20,easing:"cubic-bezier(.215,.61,.355,1)",fill:"both"})));
    Promise.allSettled(previous.animations.map(a=>a.finished)).then(()=>{if(scene===previous) cancelScene();});
  }
  function changeResults(action) {
    const previous=captureResults();
    action();renderMain();playResults(previous);
  }
  function springFrames(dx,dy) {
    return Array.from({length:31},(_,i)=>{
      const t=i/30, seconds=t*.42;
      const p=i===30?1:1-Math.exp(-16*seconds)*(Math.cos(12*seconds)+(4/3)*Math.sin(12*seconds));
      return {offset:t,transform:"translate("+dx*(1-p)+"px,"+dy*(1-p)+"px)"};
    });
  }
  for(const event of ["pointerdown","wheel","keydown"]) document.addEventListener(event,cancelScene,{capture:true,passive:true});
  document.addEventListener("pointerdown",e=>{
    if(reduced() || !e.target.closest("button") || e.button!==0) return;
    const ring=el("span",{class:"press-ring","aria-hidden":"true"});
    Object.assign(ring.style,{left:e.clientX+"px",top:e.clientY+"px"});
    document.body.append(ring);
    const a=ring.animate([{transform:"translate(-50%,-50%) scale(.3)",opacity:.5},
      {transform:"translate(-50%,-50%) scale(1)",opacity:0}],{duration:180,easing:"ease-out"});
    a.finished.catch(()=>{}).finally(()=>ring.remove());
  },true);
  function openDialog(title,body) {
    clearShared();
    dc.replaceChildren(el("div",{class:"dialog-head"},el("h2",{text:title}),button("Fechar",closeDialog,"icon-btn","close")),body);
    if(!dialog.open) dialog.showModal();
  }
  function clearShared() {
    if(!shared) return;
    if(shared.animation) shared.animation.cancel();
    if(shared.clone) shared.clone.remove();
    shared.target.style.visibility="";
    dialog.classList.remove("shared-open");shared=null;
  }
  function movePhoto(source,target,reverse=false) {
    if(reduced() || !source.isConnected || !target.isConnected) return Promise.resolve();
    dialog.classList.add("shared-open");
    const a=source.getBoundingClientRect(), b=target.getBoundingClientRect(), d=dialog.getBoundingClientRect();
    const clone=target.cloneNode(true);clone.classList.add("shared-photo");
    Object.assign(clone.style,{left:(b.left-d.left)+"px",top:(b.top-d.top)+"px",width:b.width+"px",height:b.height+"px"});
    dialog.append(clone);target.style.visibility="hidden";
    const from="translate("+(a.left-b.left)+"px,"+(a.top-b.top)+"px) scale("+a.width/b.width+","+a.height/b.height+")";
    const frames=[{transform:from},{transform:"translate(0,0) scale(1,1)"}];
    const animation=clone.animate(reverse?frames.reverse():frames,{duration:400,easing:"cubic-bezier(.65,0,.35,1)",fill:"both"});
    shared={source,target,clone,animation};
    const current=shared;
    return animation.finished.catch(()=>{}).then(()=>{
      if(shared!==current) return;
      clone.remove();target.style.visibility="";dialog.classList.remove("shared-open");
      current.clone=null;current.animation=null;
    });
  }
  async function closeDialog() {
    if(shared && shared.source.isConnected && !reduced()) {
      const {source,target}=shared;clearShared();
      await movePhoto(source,target,true);
    }
    dialog.close();
  }
  dialog.addEventListener("cancel",e=>{e.preventDefault();run(closeDialog);});
  dialog.addEventListener("close",clearShared);
  function menu(title,entries) {
    const body=el("div",{class:"menu-list"});
    for(const [label,symbol,fn,detail] of entries) {
      body.append(el("button",{class:"menu-item",type:"button",on:{click:()=>run(()=>{dialog.close();return fn();})}},
        icon(symbol),el("span",{class:"grow",text:label}),detail?el("span",{class:"meta",text:detail}):null));
    }
    openDialog(title,body);
  }
  function confirmAction(title,message,fn) {
    openDialog(title,el("div",{},el("p",{class:"description",text:message}),
      el("div",{class:"dialog-actions"},button("Cancelar",()=>dialog.close()),button("Confirmar",async()=>{await fn();dialog.close();},"primary"))));
  }
  async function changed(message) {
    await store.persist(); renderMain(); if(message) toast(message);
  }
  function navigate(tab,folder=0) {
    const previous=captureScene();
    state.tab=tab;state.folder=folder;state.query="";state.kinds.clear();state.selecting=false;state.selected.clear();
    renderHeader(); renderNav(); renderMain(); window.scrollTo({top:0,behavior:"instant"});
    playScene(previous);
  }
  function title() {
    if(state.tab==="folders" && state.folder) return (store.folders().find(f=>f.id===state.folder)||{}).name || "Pasta";
    return (tabs.find(t=>t[0]===state.tab)||tabs[0])[1];
  }
  function renderHeader() {
    const h=$("#header");
    const search=el("input",{type:"search",placeholder:"Buscar na biblioteca",value:state.query,"aria-label":"Buscar na biblioteca",
      on:{input:e=>{state.query=e.target.value;renderMain();}}});
    h.replaceChildren(...[
      el("div",{class:"top"},el("div",{class:"brand"},el("img",{src:"./icons/icon-192.png",alt:""}),"medias."),
        button("Configurações e backup",settings,"icon-btn","settings")),
      state.tab==="folders" && state.folder ? button("Todas as pastas",()=>navigate("folders"),"soft","back"):null,
      el("h1",{class:"heading",text:title()}),
      el("p",{class:"sub",text:state.tab==="planned"?"Obras que você pretende assistir.":state.tab==="watched"?"Seu histórico de obras avaliadas.":state.tab==="folders"?"Organize sua coleção em pastas.":"Sua coleção pessoal de mídias."}),
      el("div",{class:"toolbar"},el("label",{class:"search"},icon("search"),search),
        button("Adicionar",()=>state.tab==="folders"&&!state.folder?folderEditor():addMenu(),"primary","plus"))
    ].filter(Boolean));
  }
  function renderNav() {
    const nav=$("#nav"); nav.classList.toggle("compact",state.compact);
    const index=tabs.findIndex(t=>t[0]===state.tab);
    if(nav.firstChild) {
      nav.querySelector(".nav-indicator").style.setProperty("--index",Math.max(0,index));
      nav.querySelectorAll(".nav-tab").forEach((b,i)=>b.setAttribute("aria-current",i===index?"page":"false"));
      return;
    }
    const bar=el("div",{class:"nav-tabs"});
    bar.append(el("div",{class:"nav-indicator",style:{"--index":String(Math.max(0,index))}}));
    for(const [id,label,symbol] of tabs) bar.append(el("button",{class:"nav-tab",type:"button",title:label,
      "aria-label":label,"aria-current":id===state.tab?"page":"false",on:{click:()=>{if(id!==state.tab || state.folder) navigate(id);}}},
      icon(symbol),el("span",{text:label})));
    const grip=button("Recolher ou expandir navegação",()=>{state.compact=!state.compact;renderNav();},"nav-grip","grip");
    let start=null, dragged=false;
    grip.addEventListener("pointerdown",e=>{start=e.clientX;dragged=false;grip.setPointerCapture(e.pointerId);});
    grip.addEventListener("pointermove",e=>{if(start!==null && Math.abs(e.clientX-start)>24){dragged=true;}});
    grip.addEventListener("pointerup",()=>{if(dragged){state.compact=!state.compact;renderNav();}start=null;});
    grip.addEventListener("click",e=>{if(dragged){e.stopImmediatePropagation();dragged=false;}},true);
    nav.replaceChildren(bar,grip);
  }
  function visible() {
    let items=store.list();
    if(state.tab==="planned" || state.tab==="watched") items=items.filter(w=>w.watch_state===state.tab);
    if(state.tab==="folders" && state.folder) items=items.filter(w=>w.folders.includes(state.folder));
    const q=state.query.trim().toLocaleLowerCase("pt-BR");
    if(q) items=items.filter(w=>w.title.toLocaleLowerCase("pt-BR").includes(q));
    if(state.kinds.size) items=items.filter(w=>state.kinds.has(w.kind));
    const name=(a,b)=>a.title.localeCompare(b.title,"pt-BR",{sensitivity:"base"});
    items.sort((a,b)=>state.sort==="high"?b.rating-a.rating || name(a,b):
      state.sort==="low"?a.rating-b.rating || name(a,b):
      state.sort==="new"?b.created.localeCompare(a.created) || b.id-a.id:name(a,b));
    return items;
  }
  function cover(w) {
    const c=el("div",{class:"cover"});
    const name=w.custom_image || w.original_image;
    const bytes=!w.hide_image && store.images[name];
    const placeholder=()=>el("span",{class:"placeholder",text:(w.title || "M").slice(0,1).toUpperCase()});
    if(bytes) {
      if(!imageURLs.has(name)) imageURLs.set(name,URL.createObjectURL(new Blob([bytes],{type:"image/png"})));
      c.append(el("img",{src:imageURLs.get(name),alt:"",loading:"lazy",decoding:"async"}));
    } else if(!w.hide_image && /^https:\/\//i.test(w.cover_url || "")) {
      const img=el("img",{src:w.cover_url,alt:"",loading:"lazy",decoding:"async",on:{error:()=>img.replaceWith(placeholder())}});
      c.append(img);
    } else c.append(placeholder());
    return c;
  }
  function toggleSelect(id) {
    state.selecting=true;
    if(state.selected.has(id)) state.selected.delete(id); else state.selected.add(id);
    renderMain();
  }
  function card(w,i) {
    const c=cover(w);
    const score=w.watch_state==="planned"?w.expected_rating:w.rating;
    if(score!=null && (score>0 || w.watch_state==="planned"))
      c.append(el("span",{class:"score",text:Number(score).toLocaleString("pt-BR",{maximumFractionDigits:1})}));
    const selected=state.selected.has(w.id);
    if(selected) c.append(el("span",{class:"checkmark"},icon("check")));
    const info=el("div",{},el("div",{class:"card-title",text:w.title}),
      el("div",{class:"meta",text:[w.kind,w.year].filter(Boolean).join(" · ")}));
    const b=el("button",{type:"button",class:"card"+(selected?" selected":""),style:{"--i":String(i)},
      on:{click:()=>{if(b.dataset.held==="1"){b.dataset.held="";return;}
        if(state.selecting) toggleSelect(w.id); else details(w.id,c);},
      contextmenu:e=>{e.preventDefault(); if(!state.selecting) toggleSelect(w.id);}}},c,info);
    let timer=null,origin=null;
    b.addEventListener("pointerdown",e=>{
      if(e.pointerType==="mouse") return;
      origin=[e.clientX,e.clientY];timer=setTimeout(()=>{b.dataset.held="1";toggleSelect(w.id);},550);
    });
    const stop=()=>{clearTimeout(timer);timer=null;};
    b.addEventListener("pointermove",e=>{if(origin && Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>10) stop();});
    for(const event of ["pointerup","pointercancel","pointerleave"]) b.addEventListener(event,stop);
    return b;
  }
  function filters(items,previous,oldCount,oldWidth) {
    const digits=el("strong",{class:"digits"});
    const before=String(oldCount ?? items.length).padStart(String(items.length).length," ");
    const after=String(items.length).padStart(before.length," ");
    for(let i=0;i<after.length;i++) {
      const slot=el("span",{class:"digit-slot"},el("span",{class:"digit-new",text:after[i]}));
      if(before[i]!==after[i] && !reduced()) {
        const old=el("span",{class:"digit-old",text:before[i]});slot.append(old);
        const opt={duration:340,delay:i*40,easing:"cubic-bezier(.215,.61,.355,1)",fill:"both"};
        const a=old.animate([{transform:"translateY(0)"},{transform:"translateY(-110%)"}],opt);
        const b=slot.firstChild.animate([{transform:"translateY(110%)"},{transform:"translateY(0)"}],opt);
        Promise.allSettled([a.finished,b.finished]).then(()=>{old.remove();a.cancel();b.cancel();});
      }
      digits.append(slot);
    }
    const surface=el("span",{class:"count-surface","aria-hidden":"true"});
    const count=el("div",{class:"count","data-count":String(items.length)},surface,digits,el("small",{text:items.length===1?"obra":"obras"}));
    const bridge=document.createElementNS("http://www.w3.org/2000/svg","svg");
    bridge.setAttribute("class","filter-bridge");bridge.setAttribute("aria-hidden","true");
    const path=document.createElementNS("http://www.w3.org/2000/svg","path");bridge.append(path);
    const line=el("div",{class:"filters","aria-label":"Filtrar por tipo"},bridge,count);
    for(const kind of kinds) {
      const active=state.kinds.has(kind);
      const chip=el("button",{type:"button",class:"chip"+(active?" active":""),"aria-pressed":String(active),text:kind,
        on:{click:()=>changeResults(()=>{if(active) state.kinds.delete(kind); else state.kinds.add(kind);})}});
      chip.dataset.kind=kind;
      if(active) count.append(chip); else line.append(chip);
    }
    requestAnimationFrame(()=>{
      if(reduced() || !line.isConnected) return;
      const width=count.getBoundingClientRect().width;
      if(oldWidth && width && Math.abs(oldWidth-width)>1) surface.animate([
        {transform:"scaleX("+oldWidth/width+")"},{transform:"scaleX(1)"}
      ],{duration:420,easing:"cubic-bezier(.2,.8,.2,1)"});
      const moving=[];
      for(const chip of line.querySelectorAll(".chip")) {
        const old=previous.get(chip.dataset.kind), now=chip.getBoundingClientRect();
        if(old) {
          chip.animate(springFrames(old.rect.x-now.x,old.rect.y-now.y),{duration:420});
          if(old.active!==chip.classList.contains("active")) {
            chip.animate([{color:old.color},{color:getComputedStyle(chip).color}],{duration:420});
            moving.push(chip);
          }
        }
      }
      if(moving.length) {
        const start=performance.now();
        const draw=()=>{
          if(!line.isConnected) return;
          const base=bridge.getBoundingClientRect(), surface=count.getBoundingClientRect();
          let shape="";
          for(const chip of moving) {
            const r=chip.getBoundingClientRect(), a=surface.right-base.left-4, b=r.left-base.left+4;
            if(b<=a || b-a>65 || Math.abs(r.y-surface.y)>12) continue;
            const y=surface.y+surface.height/2-base.y, mid=(a+b)/2;
            shape+="M "+a+" "+(y-14)+" C "+(a+8)+" "+(y-14)+" "+(mid-5)+" "+(y-4)+" "+mid+" "+(y-4)+
              " C "+(mid+5)+" "+(y-4)+" "+(b-8)+" "+(y-14)+" "+b+" "+(y-14)+
              " L "+b+" "+(y+14)+" C "+(b-8)+" "+(y+14)+" "+(mid+5)+" "+(y+4)+" "+mid+" "+(y+4)+
              " C "+(mid-5)+" "+(y+4)+" "+(a+8)+" "+(y+14)+" "+a+" "+(y+14)+" Z ";
          }
          path.setAttribute("d",shape);
          if(performance.now()-start<440) requestAnimationFrame(draw); else path.setAttribute("d","");
        };
        requestAnimationFrame(draw);
      }
    });
    return line;
  }
  function sortMenu() {
    menu("Ordenar e exibir",[
      ...sorts.map(([id,label])=>[label,"sort",()=>{state.sort=id;renderMain();},state.sort===id?"Atual":null]),
      [state.list?"Exibir em grade":"Exibir em lista",state.list?"grid":"list",()=>{state.list=!state.list;renderMain();}],
      ["Selecionar obras","check",()=>{state.selecting=true;renderMain();}]
    ]);
  }
  function folderList() {
    const box=el("div",{class:"folder-list"});
    const folders=store.folders(), items=store.list(), q=state.query.toLocaleLowerCase("pt-BR");
    const shown=folders.filter(f=>f.name.toLocaleLowerCase("pt-BR").includes(q));
    for(const f of shown) {
      const count=items.filter(w=>w.folders.includes(f.id)).length;
      box.append(el("div",{class:"folder-row"},
        el("button",{type:"button",class:"row grow",style:{"text-align":"left"},on:{click:()=>navigate("folders",f.id)}},
          icon("folder"),el("span",{class:"grow"},el("strong",{text:f.name}),el("span",{class:"meta",text:count+" obras"})),icon("next")),
        button("Opções da pasta",()=>menu(f.name,[
          ["Renomear","edit",()=>folderEditor(f)],
          ["Excluir pasta","trash",()=>confirmAction("Excluir pasta","As obras continuarão na biblioteca.",async()=>{
            store.removeFolder(f.id); await changed("Pasta excluída.");})]
        ]),"icon-btn","more")));
    }
    if(!shown.length) box.append(el("div",{class:"empty"},el("strong",{text:"Nenhuma pasta"}),"Crie uma pasta para organizar suas obras.",
      el("div",{},button("Criar pasta",()=>folderEditor(),"primary"))));
    return box;
  }
  function renderMain(enter=false) {
    const main=$("#main"), old=new Map();
    const oldCount=main.querySelector(".count")?.dataset.count;
    const oldWidth=main.querySelector(".count")?.getBoundingClientRect().width;
    main.querySelectorAll(".chip").forEach(c=>old.set(c.dataset.kind,{
      rect:c.getBoundingClientRect(),active:c.classList.contains("active"),color:getComputedStyle(c).color
    }));
    const scroll=main.querySelector(".filters")?.scrollLeft || 0;
    if(state.tab==="folders" && !state.folder) {main.replaceChildren(folderList());return;}
    const items=visible(), content=el("div",{class:enter?"page-enter":""});
    content.append(filters(items,old,oldCount,oldWidth));
    const actions=el("div",{class:"actions"});
    if(state.selecting) {
      actions.append(button("Selecionar tudo",()=>{items.forEach(w=>state.selected.add(w.id));renderMain();},"soft"),
        button("Mover",()=>moveSelected(), "secondary"),
        button("Concluir",()=>{state.selecting=false;state.selected.clear();renderMain();},"soft"));
    } else actions.append(button("Ordenar e exibir",sortMenu,"icon-btn","sort"));
    content.append(el("div",{class:"section-head"},el("h2",{text:state.selecting?state.selected.size+" selecionadas":"Obras"}),actions));
    if(items.length) content.append(el("div",{class:"grid"+(state.list?" list":"")},items.map(card)));
    else content.append(el("div",{class:"empty"},el("strong",{text:state.query || state.kinds.size?"Nenhum resultado":"Sua coleção está vazia"}),
      state.query || state.kinds.size?"Tente outra busca ou filtro.":"Adicione uma obra para começar.",
      el("div",{},button("Adicionar obra",addMenu,"primary"))));
    main.replaceChildren(content);
    const f=main.querySelector(".filters"); if(f) f.scrollLeft=scroll;
  }
  function moveSelected() {
    const ids=[...state.selected], folders=store.folders();
    if(!ids.length) return toast("Selecione ao menos uma obra.");
    if(!folders.length) return folderEditor();
    menu("Mover para pasta",folders.map(f=>[f.name,"folder",async()=>{
      store.move(ids,f.id,state.tab==="folders"?state.folder:0);
      state.selecting=false;state.selected.clear();await changed("Obras movidas.");
    }]));
  }
  function field(label,input) { return el("label",{class:"field"},label,input); }
  function input(value="",attrs={}) { return el("input",{value,...attrs}); }
  function select(options,value) {
    const s=el("select",{},options.map(o=>el("option",{value:o[0],text:o[1]})));
    s.value=String(value);return s;
  }
  function folderEditor(f={}) {
    const name=input(f.name || "",{required:true,maxLength:120,placeholder:"Nome da pasta"});
    const form=el("form",{class:"form"},field("Nome",name),
      el("button",{class:"primary",type:"submit",text:"Salvar pasta"}));
    form.addEventListener("submit",e=>{e.preventDefault();run(async()=>{
      store.folder(name.value,f.id);await store.persist();dialog.close();renderHeader();renderMain();toast("Pasta salva.");
    });});
    openDialog(f.id?"Renomear pasta":"Nova pasta",form);name.focus();
  }
  function addMenu() {
    menu("Adicionar obras",[
      ["Pesquisar catálogo","search",catalog],
      ["Cadastrar manualmente","plus",()=>editor()]
    ]);
  }
  async function toPNG(blob) {
    const bitmap=await createImageBitmap(blob);
    const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const png=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    if(!png) throw Error("Não foi possível preparar a imagem.");
    return new Uint8Array(await png.arrayBuffer());
  }
  async function fetchJSON(url,options={}) {
    const response=await fetch(url,{...options,signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw Error("O catálogo está indisponível. Tente novamente.");
    return response.json();
  }
  async function cacheCover(w) {
    if(!w.cover_url || w.original_image) return;
    try {
      const r=await fetch(w.cover_url,{signal:AbortSignal.timeout(12000)});
      if(r.ok) w.original_image=store.image(await toPNG(await r.blob()));
    } catch(e) { /* The catalog may not allow browser image downloads. */ }
  }
  function editor(existing={}) {
    const w={...existing};
    const title=input(w.title || "",{required:true,maxLength:500,placeholder:"Título da obra"});
    const kind=select(kinds.map(k=>[k,k]),w.kind || "Anime");
    const status=select([["watched","Assistida"],["planned","Larp"]],w.watch_state || (state.tab==="planned"?"planned":"watched"));
    const rating=input(w.rating || "",{type:"number",min:0,max:10,step:.1,placeholder:"0 a 10"});
    const expected=input(w.expected_rating ?? "",{type:"number",min:0,max:10,step:.1,placeholder:"0 a 10"});
    const year=input(w.year || "",{maxLength:20,placeholder:"Ano"});
    const synopsis=el("textarea",{value:w.synopsis || "",placeholder:"Sinopse"});
    const extra=input(w.extra || "",{placeholder:"Informações adicionais"});
    const photo=input("",{type:"file",accept:"image/*"});
    const hide=input("",{type:"checkbox",checked:!!w.hide_image});
    const folderChecks=store.folders().map(f=>[f,input("",{type:"checkbox",checked:(w.folders || []).includes(f.id)})]);
    const ratingField=field("Sua nota",rating), expectedField=field("Nota esperada",expected);
    const update=()=>{ratingField.hidden=status.value==="planned";expectedField.hidden=status.value!=="planned";};
    status.addEventListener("change",update);update();
    const form=el("form",{class:"form"},field("Título",title),el("div",{class:"two"},field("Tipo",kind),field("Situação",status)),
      el("div",{class:"two"},ratingField,expectedField),field("Ano",year),field("Sinopse",synopsis),field("Informações",extra),
      field("Capa personalizada",photo),el("label",{class:"choice"},hide,"Ocultar capa"),
      folderChecks.length?el("div",{},el("div",{class:"meta",text:"Pastas"}),folderChecks.map(([f,c])=>el("label",{class:"choice"},c,f.name))):null,
      el("button",{class:"primary",type:"submit",text:"Salvar obra"}));
    form.addEventListener("submit",e=>{e.preventDefault();run(async()=>{
      const submit=form.querySelector("[type=submit]");submit.disabled=true;submit.textContent="Salvando…";
      try {
        Object.assign(w,{title:title.value.trim(),kind:kind.value,watch_state:status.value,rating:Number(rating.value || 0),
          expected_rating:expected.value===""?null:Number(expected.value),year:year.value,synopsis:synopsis.value,extra:extra.value,
          hide_image:hide.checked,folders:folderChecks.filter(([,c])=>c.checked).map(([f])=>f.id)});
        if(!w.title) throw Error("Informe o título.");
        if(photo.files[0]) w.custom_image=store.image(await toPNG(photo.files[0]));
        await cacheCover(w);
        store.save(w);await store.persist();dialog.close();renderMain();toast("Obra salva.");
      } finally {submit.disabled=false;submit.textContent="Salvar obra";}
    });});
    openDialog(w.id?"Editar obra":"Nova obra",form);
  }
  function details(id,source) {
    const w=store.list().find(x=>x.id===id);if(!w) return;
    const score=w.watch_state==="planned"?w.expected_rating:w.rating;
    const info=el("div",{},el("h3",{text:w.title}),el("p",{class:"sub",text:[w.kind,w.year].filter(Boolean).join(" · ")}),
      el("p",{class:"sub",text:(w.watch_state==="planned"?"Nota esperada":"Nota")+" · "+(score==null?"Sem nota":score.toLocaleString("pt-BR"))}));
    const names=store.folders().filter(f=>w.folders.includes(f.id)).map(f=>f.name);
    const body=el("div",{},el("div",{class:"detail"},cover(w),info),
      w.synopsis?el("p",{class:"description",text:w.synopsis.replace(/<[^>]*>/g,"")}):null,
      w.extra?el("p",{class:"description",text:w.extra}):null,
      names.length?el("p",{class:"sub",text:"Pastas · "+names.join(", ")}):null,
      el("div",{class:"dialog-actions"},
        button("Excluir",()=>confirmAction("Excluir obra","Esta obra será removida da biblioteca.",async()=>{
          store.remove(id);await changed("Obra excluída.");}),"soft","trash"),
        button(w.watch_state==="planned"?"Marcar assistida":"Mover para Larps",async()=>{
          w.watch_state=w.watch_state==="planned"?"watched":"planned";store.save(w);await changed("Situação atualizada.");dialog.close();
        },"secondary"),
        button("Editar",()=>editor(w),"primary","edit")));
    openDialog("Detalhes",body);
    if(source) run(()=>movePhoto(source,body.querySelector(".detail .cover")));
  }
  function settings() {
    menu("Configurações",[
      ["Exportar backup","download",exportBackup],
      ["Importar backup","upload",()=>$("#backup-file").click()],
      [document.body.classList.contains("light")?"Tema escuro":"Tema claro","settings",()=>{
        document.body.classList.toggle("light");localStorage.setItem("medias-theme",document.body.classList.contains("light")?"light":"dark");
      }],
      ["Criar pasta","folder",()=>folderEditor()],
      ["Adicionar ao início","plus",installHelp]
    ]);
  }
  async function exportBackup() {
    const bytes=store.backup(fflate), blob=new Blob([bytes],{type:"application/zip"});
    const file=new File([blob],"medias-backup-"+new Date().toISOString().slice(0,10)+".zip",{type:"application/zip"});
    if(navigator.canShare && navigator.canShare({files:[file]})) {
      try {await navigator.share({files:[file],title:"Backup medias."});return;} catch(e) {if(e.name==="AbortError") return;}
    }
    const url=URL.createObjectURL(blob), a=el("a",{href:url,download:file.name});
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);toast("Backup preparado.");
  }
  $("#backup-file").addEventListener("change",e=>{
    const file=e.target.files[0];e.target.value="";if(!file) return;
    confirmAction("Importar backup","A biblioteca atual será substituída. Uma cópia de recuperação será guardada neste navegador.",async()=>{
      await store.restore(new Uint8Array(await file.arrayBuffer()),fflate);
      for(const url of imageURLs.values()) URL.revokeObjectURL(url);imageURLs.clear();
      navigate("all");toast("Backup importado.");
    });
  });
  let installPrompt;
  window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;});
  async function installHelp() {
    if(installPrompt) {await installPrompt.prompt();installPrompt=null;return;}
    openDialog("Instalar medias.",el("div",{},el("p",{class:"description",text:"No iPhone ou iPad, abra esta página no Safari, toque em Compartilhar e escolha Adicionar à Tela de Início. Em outros navegadores, procure a opção de instalar aplicativo."}),
      el("p",{class:"sub",text:"Abra o aplicativo uma vez conectado para disponibilizá-lo offline."})));
  }
  async function searchCatalog(q,kind) {
    const term=encodeURIComponent(q);
    if(kind==="Anime") {
      const query="query ($s:String){Page(perPage:15){media(search:$s,type:ANIME){id title{romaji english} startDate{year} description(asHtml:false) coverImage{large} siteUrl format}}}";
      const data=await fetchJSON("https://graphql.anilist.co",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query,variables:{s:q}})});
      if(data.errors) throw Error("Não foi possível consultar o AniList.");
      return (data.data?.Page?.media || []).map(x=>({title:x.title.romaji || x.title.english,kind,source:"AniList",source_id:String(x.id),
        year:String(x.startDate?.year || ""),synopsis:(x.description || "").replace(/<[^>]*>/g,""),cover_url:x.coverImage?.large || "",original_url:x.siteUrl || "",extra:x.format || ""}));
    }
    if(kind==="Livro") {
      const d=await fetchJSON("https://openlibrary.org/search.json?q="+term+"&limit=15&fields=key,title,author_name,first_publish_year,cover_i");
      return (d.docs || []).map(x=>({title:x.title,kind,source:"OpenLibrary",source_id:x.key,year:String(x.first_publish_year || ""),
        original_url:"https://openlibrary.org"+x.key,cover_url:x.cover_i?"https://covers.openlibrary.org/b/id/"+x.cover_i+"-L.jpg":"",extra:(x.author_name || []).join(", ")}));
    }
    if(kind==="Série") {
      const d=await fetchJSON("https://api.tvmaze.com/search/shows?q="+term);
      return d.slice(0,15).map(({show:x})=>({title:x.name,kind,source:"TVMaze",source_id:String(x.id),year:(x.premiered || "").slice(0,4),
        synopsis:(x.summary || "").replace(/<[^>]*>/g,""),cover_url:x.image?.original || x.image?.medium || "",original_url:x.url || ""}));
    }
    if(kind==="Filme") {
      const d=await fetchJSON("https://itunes.apple.com/search?term="+term+"&entity=movie&limit=15&country=BR");
      return (d.results || []).map(x=>({title:x.trackName,kind,source:"iTunes",source_id:String(x.trackId),year:(x.releaseDate || "").slice(0,4),
        synopsis:x.longDescription || x.shortDescription || "",cover_url:(x.artworkUrl100 || "").replace(/100x100bb/, "600x600bb"),original_url:x.trackViewUrl || ""}));
    }
    return [];
  }
  function catalog() {
    const query=input("",{required:true,placeholder:"Nome da obra"});
    const kind=select(kinds.filter(k=>k!=="Outro").map(k=>[k,k]),"Anime");
    const status=select([["planned","Larps"],["watched","Assistidas"]],state.tab==="watched"?"watched":"planned");
    const results=el("div",{class:"results"}), chosen=new Set();
    const submit=el("button",{class:"primary",type:"submit",text:"Pesquisar"});
    const add=button("Adicionar selecionadas",async()=>{
      if(!chosen.size) return toast("Selecione uma obra.");
      const list=[...chosen];
      add.disabled=true;add.textContent="Adicionando…";
      try {
        const existing=store.list();let n=0,skipped=0;
        for(let i=0;i<list.length;i+=4) {
          const batch=list.slice(i,i+4);
          await Promise.all(batch.map(w=>cacheCover(w)));
          for(const w of batch) {
            if(existing.some(x=>(x.source===w.source && x.source_id===w.source_id) ||
              (x.kind===w.kind && x.title.toLocaleLowerCase()===w.title.toLocaleLowerCase()))) {skipped++;continue;}
            w.watch_state=status.value;w.folders=state.folder?[state.folder]:[];
            const id=store.save(w);existing.push({...w,id});n++;
          }
        }
        await store.persist();dialog.close();renderMain();toast(n+" adicionadas"+(skipped?", "+skipped+" já existentes.":"."));
      } finally {add.disabled=false;add.textContent="Adicionar selecionadas";}
    },"secondary","plus");
    add.disabled=true;
    const form=el("form",{class:"form"},field("Tipo",kind),field("Título",query),submit,field("Adicionar em",status),results,add);
    form.addEventListener("submit",e=>{e.preventDefault();run(async()=>{
      submit.disabled=true;submit.textContent="Pesquisando…";chosen.clear();add.disabled=true;results.replaceChildren();
      try {
        const found=await searchCatalog(query.value.trim(),kind.value);
        if(!found.length) results.append(el("p",{class:"sub",text:"Nenhum resultado."}));
        else {
          const checks=[];
          const all=button("Selecionar tudo",()=>{
            const on=chosen.size!==found.length;
            for(const [w,c] of checks) {c.checked=on;if(on) chosen.add(w);else chosen.delete(w);}
            add.disabled=!chosen.size;all.textContent=on?"Desmarcar tudo":"Selecionar tudo";
          },"soft");
          results.append(all);
          for(const w of found) {
            const c=input("",{type:"checkbox",on:{change:()=>{if(c.checked) chosen.add(w);else chosen.delete(w);add.disabled=!chosen.size;}}});
            checks.push([w,c]);
            results.append(el("label",{class:"result"},c,el("span",{class:"grow"},el("strong",{text:w.title || "Sem título"}),el("div",{class:"meta",text:w.year || w.kind}))));
          }
        }
      } catch(e) {results.append(el("p",{class:"sub",text:e.message || "Falha na pesquisa."}));}
      finally {submit.disabled=false;submit.textContent="Pesquisar";}
    });});
    openDialog("Pesquisar catálogo",form);
  }
  async function start() {
    if(localStorage.getItem("medias-theme")==="light") document.body.classList.add("light");
    SQL=await initSqlJs({locateFile:()=>new URL("./vendor/sql-wasm.wasm",location.href).href});
    store=await MediaStore.Store.open(SQL);
    renderHeader();renderNav();renderMain();playScene(null);
    if("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(()=>toast("O modo offline não pôde ser ativado."));
  }
  start().catch(e=>{
    $("#main").replaceChildren(el("div",{class:"empty"},el("strong",{text:"Não foi possível abrir a biblioteca"}),String(e.message || e),
      el("div",{},button("Tentar novamente",()=>location.reload(),"primary"))));
  });
})();
