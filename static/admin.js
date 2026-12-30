(()=>{'use strict';const csrf=document.querySelector('meta[name=csrf-token]').content;let all=[],current=null,dirty=false;const editor=document.getElementById('editor'),list=document.getElementById('project-list');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url,opts={}){opts.headers={...(opts.headers||{}),'X-CSRF-Token':csrf};if(opts.body&&!(opts.body instanceof FormData)){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(opts.body)}const res=await fetch(url,opts),data=await res.json().catch(()=>({error:'Ошибка сервера'}));if(!res.ok)throw new Error(data.error||'Ошибка запроса');return data}
let toastTimer;function toast(message,error=false){const el=document.getElementById('toast');el.textContent=message;el.className=error?'error':'';el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,4500)}
const text=(ru='',en='')=>({ru,en});function blank(){return {kind:'project',related_id:null,slug:'',title:text(),category:text(),summary:text(),url:'',feature:'',cover:'',feature_image:'',cover_fit:'contain',canvas_images:[],detail_image:'',detail_fit:'contain',darkness:null,background:'#161616',background_image:'',blur:18,published:false,blocks:[]}}
function readPath(obj,path){return path.split('.').reduce((o,k)=>o?.[k],obj)}function setPath(obj,path,value){let a=path.split('.'),key=a.pop();let parent=a.reduce((o,k)=>o[k],obj);parent[key]=value}
function field(label,path,type='text',full=false,extra=''){const val=readPath(current,path);return `<label class="field ${full?'full':''}"><span>${label}</span>${type==='textarea'?`<textarea data-path="${path}" ${extra}>${esc(val)}</textarea>`:`<input data-path="${path}" type="${type}" value="${esc(val)}" ${extra}>`}</label>`}
function bilingual(label,path,area=false){return field(label+' · RU',path+'.ru',area?'textarea':'text')+field(label+' · EN',path+'.en',area?'textarea':'text')}
function uploadField(label,path,accept){let val=readPath(current,path)||'';return `<div class="field full"><span>${label}</span><div class="upload-row"><input type="file" data-upload="${path}" accept="${accept}"><button type="button" class="secondary" data-clear="${path}">Убрать</button>${val&&/\.(png|jpg|gif|webp)$/.test(val)?`<img src="${esc(val)}" alt="">`:''}<small>${val?esc(val.split('/').pop()):'Файл не выбран'}</small></div></div>`}
const names={text:'Только текст',image_left:'Изображение слева',image_right:'Изображение справа',image:'Изображение на всю ширину',video:'Видео'};
const attachmentLimit=20;
const postFilter=document.getElementById('post-filter');
let postPanel='text';
postFilter.addEventListener('change',renderList);
function filteredPosts(){
  const filter=postFilter.value;
  return all.filter(post=>filter==='all'||(filter==='draft'?!post.published:post.kind===filter));
}
function postEditorNavigation(){
  const tabs={text:'Текст RU / EN',media:'Медиа и оформление',files:'Файлы для скачивания'};
  return `<nav class="post-editor-tabs" aria-label="Редактор записи">${Object.entries(tabs).map(([key,label])=>
    `<button type="button" class="secondary" data-post-tab="${key}">${label}</button>`).join('')}</nav>`;
}
function bindPostEditor(){
  const tabs=editor.querySelectorAll('[data-post-tab]');
  const panels=editor.querySelectorAll('[data-post-panel]');
  function show(){
    tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.postTab===postPanel)));
    panels.forEach(panel=>panel.hidden=panel.dataset.postPanel!==postPanel);
  }
  tabs.forEach(tab=>tab.onclick=()=>{postPanel=tab.dataset.postTab;show()});
  show();
}
const attachmentUploads=new WeakSet();
function attachmentFields(project){
  return `<details class="editor-section" open>
    <summary>Файлы для скачивания · ${project.attachments.length}</summary>
    <p class="editor-help">До ${attachmentLimit} файлов любого формата. Один файл должен быть меньше 150 МиБ. Ссылки появятся на странице после сохранения опубликованной записи.</p>
    <label class="field"><span>Прикрепить файлы</span><input type="file" data-attachment-upload multiple ${attachmentUploads.has(project)?'disabled':''}></label>
    ${project.attachments.length?`<ul class="attachment-editor-list">${project.attachments.map((file,i)=>`<li><span>${esc(file.name)}</span><button type="button" class="danger" data-attachment-remove="${i}">Убрать</button></li>`).join('')}</ul>`:''}
  </details>`;
}
function bindAttachments(project){
  const input=editor.querySelector('[data-attachment-upload]');
  input.onchange=async()=>{
    const files=[...input.files];
    if(!files.length)return;
    if(project.attachments.length+files.length>attachmentLimit){
      input.value='';
      toast(`Добавьте не более ${attachmentLimit} файлов`,true);
      return;
    }
    attachmentUploads.add(project);
    input.disabled=true;
    toast('Загрузка вложений…');
    try{
      for(const file of files){
        const body=new FormData();
        body.append('file',file);
        const attachment=await api('/api/admin/attachments',{method:'POST',body});
        if(current!==project)return;
        project.attachments.push(attachment);
        dirty=true;
      }
      toast('Файлы загружены. Сохраните публикацию.');
    }catch(error){
      if(current===project)toast(error.message,true);
    }finally{
      attachmentUploads.delete(project);
      if(current===project)render();
    }
  };
  editor.querySelectorAll('[data-attachment-remove]').forEach(button=>{
    button.onclick=()=>{
      project.attachments.splice(Number(button.dataset.attachmentRemove),1);
      dirty=true;
      render();
    };
  });
}
function attachmentUploadPending(){
  if(!attachmentUploads.has(current))return false;
  toast('Дождитесь окончания загрузки вложений',true);
  return true;
}
function renderList(){list.innerHTML=filteredPosts().map(p=>`<button class="project-option ${current?.id===p.id?'active':''}" data-id="${p.id}"><span>${esc(p.title.ru||p.slug)}</span><small>${p.kind==='news'?'НОВОСТЬ · ':''}${p.published?'ОПУБЛ.':'ЧЕРНОВИК'}</small></button>`).join('');list.querySelectorAll('[data-id]').forEach(btn=>btn.onclick=()=>{if(dirty&&!confirm('Несохранённые изменения будут потеряны. Продолжить?'))return;current=structuredClone(all.find(p=>p.id===+btn.dataset.id));postPanel='text';dirty=false;render()})}
function render(){renderList();if(!current)return;current.canvas_images ||= [];current.attachments ||= [];editor.innerHTML=`<div class="editor-head"><div><h2>${esc(current.title.ru||'Новый проект')}</h2><p>Создайте две языковые версии и наполните страницу элементами.</p></div></div><div class="post-actions"><button id="save">${current.published?'Сохранить изменения':'Сохранить черновик'}</button><button id="publish" class="secondary">${current.published?'Снять с публикации':'Опубликовать'}</button><button type="button" class="secondary" id="unsaved-preview">Предпросмотр без сохранения</button>${current.id?'<button class="danger" id="delete">Удалить проект</button>':''}</div>${postEditorNavigation()}
<section data-post-panel="text"><div class="fields"><label class="field full"><span>Тип публикации</span><select data-path="kind"><option value="project" ${current.kind==='project'?'selected':''}>Проект</option><option value="news" ${current.kind==='news'?'selected':''}>Новость</option></select></label>${current.kind==='news'?`<label class="field full"><span>Связанный проект (необязательно)</span><select data-path="related_id"><option value="">Нет</option>${all.filter(p=>p.kind==='project'&&p.id!==current.id).map(p=>`<option value="${p.id}" ${current.related_id===p.id?'selected':''}>${esc(p.title.ru||p.slug)}${p.published?'':' · черновик'}</option>`).join('')}</select></label><p class="editor-help field full">Ссылка появится только после публикации связанного проекта.</p>`:''}${field('Адрес страницы · латиница и дефисы','slug','text',true,'placeholder="my-project"')}${bilingual('Название','title')}${bilingual('Категория','category')}${bilingual('Краткое описание','summary',true)}${field('Ссылка на основной ресурс','url','url',true,'placeholder="https://…"')}</div></section><section data-post-panel="media"><details class="editor-section" open><summary>Изображения и оформление</summary><div class="fields"><label class="field"><span>Специальный раздел на главной</span><select data-path="feature"><option value="">Нет</option><option value="connect" ${current.feature==='connect'?'selected':''}>Connect</option><option value="book" ${current.feature==='book'?'selected':''}>Книга</option></select></label>${field('Цвет фона страницы','background','color')}<label class="field full"><span>Размытие фонового изображения: <b id="blur-value">${esc(current.blur)}</b> px</span><input type="range" min="0" max="60" data-path="blur" value="${esc(current.blur)}"></label>${uploadField('Изображение проекта на холсте','cover','image/png,image/jpeg,image/gif,image/webp')}<label class="field full"><span>Отображение изображения на холсте</span><select data-path="cover_fit"><option value="contain" ${current.cover_fit!=='cover'?'selected':''}>Целиком — для прозрачных и разных форм</option><option value="cover" ${current.cover_fit==='cover'?'selected':''}>Заполнить — края могут обрезаться</option></select></label><div class="field full canvas-more"><span>Дополнительные изображения проекта на холсте</span><p class="editor-help">Каждая уникальная картинка появляется на холсте один раз. Идентичные файлы не дублируются. Все ведут на этот проект.</p><input type="file" data-canvas-upload accept="image/png,image/jpeg,image/gif,image/webp" multiple><div class="canvas-previews">${current.canvas_images.map((im,i)=>`<div><img src="${esc(im)}" alt=""><button type="button" class="danger" data-canvas-remove="${i}" aria-label="Убрать изображение">Убрать</button></div>`).join('')}</div></div>${uploadField('Изображение страницы проекта (необязательно)','detail_image','image/png,image/jpeg,image/gif,image/webp')}<label class="field full"><span>Отображение изображения на странице проекта</span><select data-path="detail_fit"><option value="contain" ${current.detail_fit!=='cover'?'selected':''}>Целиком — без обрезки, любые пропорции</option><option value="cover" ${current.detail_fit==='cover'?'selected':''}>Заполнить 16:9 — края могут обрезаться</option></select></label><p class="editor-help field full">Для режима «Заполнить» подойдёт изображение 1600 × 900 px (16:9). В режиме «Целиком» можно загружать любые пропорции. Если файл не выбран, используется основное изображение холста.</p>${uploadField('Изображение отдельного раздела на главной (Connect или книга)','feature_image','image/png,image/jpeg,image/gif,image/webp')}<p class="editor-help field full">Для Connect видео из содержимого страницы показывается вместо изображения. Если изображение не задано, для Connect используется встроенная графика, для книги — изображение с холста.</p>${uploadField('Фоновое изображение страницы','background_image','image/png,image/jpeg,image/gif,image/webp')}<label class="field full"><span>Затемнение фона: <b id="darkness-value">${current.darkness??70}</b>% ${current.darkness==null?'(по умолчанию)':''}</span><input type="range" min="0" max="100" data-path="darkness" value="${current.darkness??70}"></label><div class="field full"><span>Предпросмотр фона</span><div class="background-preview" id="background-preview"><div class="background-preview-img"></div><div class="background-preview-copy"><b>Заголовок проекта</b><p>Проверьте читаемость текста на выбранном фоне.</p></div></div><small>Цвет, размытие и затемнение показаны приблизительно. Для полной проверки откройте предпросмотр страницы.</small></div></div></details></section><section data-post-panel="files">${attachmentFields(current)}</section><div class="publication-status"><strong>${current.published?'Опубликовано':'Черновик'}</strong><p id="readiness" aria-live="polite"></p></div><p class="editor-help">Заголовок, категория и краткое описание обязательны на обоих языках. Для загруженных изображений нужны описания на обоих языках. Если в элементе заполнен текст, заполните его и на другом языке. До публикации можно сохранять черновик.</p><section data-post-panel="text"><details class="editor-section" open><summary>Содержимое страницы · ${current.blocks.length} элементов</summary><p class="editor-help">Добавляйте и меняйте порядок элементов. Пустое место для изображения можно заполнить позже.</p><div id="blocks">${current.blocks.map((b,i)=>`<div class="block-editor"><div class="block-bar"><strong>${i+1}. ${names[b.type]}</strong><div class="block-actions"><button class="secondary" data-up="${i}" aria-label="Вверх">↑</button><button class="secondary" data-down="${i}" aria-label="Вниз">↓</button><button class="danger" data-remove="${i}">Удалить</button></div></div><div class="fields">${bilingual('Заголовок',`blocks.${i}.heading`)}${bilingual('Текст',`blocks.${i}.text`,true)}${b.type!=='text'?uploadField(b.type==='video'?'Видео':'Изображение или GIF',`blocks.${i}.media`,b.type==='video'?'video/mp4,video/webm':'image/png,image/jpeg,image/gif,image/webp'):''}${b.type!=='text'?bilingual('Описание изображения для доступности',`blocks.${i}.alt`):''}</div></div>`).join('')}</div><div class="add-blocks">${Object.entries(names).map(([k,v])=>`<button class="secondary" data-add="${k}">+ ${v}</button>`).join('')}</div></details></section>`;
bindPostEditor();
bindAttachments(current);
editor.querySelectorAll('[data-path]').forEach(el=>{const event=el.type==='checkbox'||el.tagName==='SELECT'?'change':'input';el.addEventListener(event,()=>{let v=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;if(el.dataset.path==='related_id')v=v?Number(v):null;setPath(current,el.dataset.path,v);dirty=true;updateReadiness();if(el.dataset.path==='kind'){if(v==='news')current.feature='';else current.related_id=null;render();return}if(el.dataset.path==='blur')document.getElementById('blur-value').textContent=v;if(el.dataset.path==='darkness')document.getElementById('darkness-value').textContent=v;if(['blur','darkness','background'].includes(el.dataset.path))updateBG()})});
editor.querySelectorAll('[data-upload]').forEach(el=>el.addEventListener('change',async()=>{if(!el.files[0])return;const fd=new FormData();fd.append('file',el.files[0]);try{toast('Загрузка файла…');const d=await api('/api/admin/upload',{method:'POST',body:fd});setPath(current,el.dataset.upload,d.url);dirty=true;render();toast('Файл загружен. Не забудьте сохранить проект.')}catch(e){toast(e.message,true)}}));
function updateBG(){let box=document.getElementById('background-preview'),bg=box.querySelector('.background-preview-img');box.style.background=current.background;let a=(current.darkness??70)/100;bg.style.backgroundImage=current.background_image?`linear-gradient(rgba(12,12,12,${a}),rgba(12,12,12,${a})),url("${current.background_image}")`:'none';bg.style.filter=`blur(${current.blur}px)`}updateBG();
editor.querySelector('[data-canvas-upload]').onchange=async e=>{let files=[...e.target.files];if(current.canvas_images.length+files.length>60){toast('Не более 60 изображений',true);return}e.target.disabled=true;try{for(let f of files){let fd=new FormData();fd.append('file',f);let d=await api('/api/admin/upload',{method:'POST',body:fd});if(!/\.(png|jpg|gif|webp)$/.test(d.url))throw Error('Выберите изображение');current.canvas_images.push(d.url);dirty=true}toast('Изображения загружены. Сохраните проект.')}catch(err){toast(err.message,true)}finally{render()}};
editor.querySelectorAll('[data-canvas-remove]').forEach(b=>b.onclick=()=>{current.canvas_images.splice(+b.dataset.canvasRemove,1);dirty=true;render()});
document.getElementById('unsaved-preview').onclick=async()=>{let lang=document.getElementById('preview-lang').value;try{let r=await fetch('/api/admin/preview-unsaved/'+lang,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(current)});if(!r.ok){let d=await r.json();throw Error(d.error||'Ошибка предпросмотра')}document.getElementById('preview-frame').srcdoc=await r.text();document.getElementById('preview-dialog').showModal()}catch(e){toast(e.message,true)}};
editor.querySelectorAll('[data-clear]').forEach(b=>b.onclick=()=>{setPath(current,b.dataset.clear,'');dirty=true;render()});editor.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{current.blocks.push({type:b.dataset.add,heading:text(),text:text(),alt:text(),media:''});dirty=true;render()});editor.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{current.blocks.splice(+b.dataset.remove,1);dirty=true;render()});editor.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{let i=+b.dataset.up;if(i>0){[current.blocks[i-1],current.blocks[i]]=[current.blocks[i],current.blocks[i-1]];dirty=true;render()}});editor.querySelectorAll('[data-down]').forEach(b=>b.onclick=()=>{let i=+b.dataset.down;if(i<current.blocks.length-1){[current.blocks[i+1],current.blocks[i]]=[current.blocks[i],current.blocks[i+1]];dirty=true;render()}});
function updateReadiness(){let missing=[];if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(current.slug))missing.push('корректный адрес');for(let k of ['title','category','summary'])if(!current[k].ru.trim()||!current[k].en.trim())missing.push(({title:'название',category:'категория',summary:'описание'})[k]+' на RU и EN');for(const b of current.blocks){if(['image','image_left','image_right'].includes(b.type)&&b.media&&(!b.alt.ru.trim()||!b.alt.en.trim())){missing.push('alt изображения на RU и EN');break}}document.getElementById('readiness').textContent=missing.length?'Для публикации: '+missing.join(', ')+'.':'Основные поля заполнены. При публикации сервер дополнительно проверит элементы.'}updateReadiness();
async function persist(next){if(attachmentUploadPending())return;let original=all.find(p=>p.id===current.id);if(original&&original.slug!==current.slug&&!confirm('Адрес страницы изменится: старые ссылки перестанут работать. Продолжить?'))return;let was=current.published;if(next!==undefined)current.published=next;try{const d=await api('/api/admin/projects',{method:'POST',body:current});current.id=d.id;dirty=false;await refresh();render();toast(current.published?'Публикация сохранена':'Черновик сохранён')}catch(e){current.published=was;toast(e.message,true)}}
document.getElementById('save').onclick=()=>persist();document.getElementById('publish').onclick=()=>{if(current.published&&!confirm('Снять страницу с публикации? Она станет черновиком.'))return;persist(!current.published)};document.getElementById('delete')?.addEventListener('click',async()=>{if(!confirm('Удалить проект? Это действие нельзя отменить. Загруженные файлы останутся на сервере.'))return;try{await api('/api/admin/projects/'+current.id,{method:'DELETE'});current=null;dirty=false;await refresh();editor.innerHTML='<div class="empty-editor"><span>*</span><h2>Проект удалён.</h2></div>';renderList();toast('Проект удалён')}catch(e){toast(e.message,true)}})}
document.getElementById('preview-close').onclick=()=>document.getElementById('preview-dialog').close();document.getElementById('preview-width').onchange=e=>document.getElementById('preview-frame').classList.toggle('phone',e.target.value==='phone');
async function refresh(){all=await api('/api/admin/projects');renderList()}
document.getElementById('new-project').onclick=()=>{if(dirty&&!confirm('Несохранённые изменения будут потеряны. Продолжить?'))return;current=blank();postPanel='text';dirty=false;render()};document.getElementById('logout').onclick=async()=>{if(dirty&&!confirm('Несохранённые изменения будут потеряны. Выйти?'))return;await api('/api/admin/logout',{method:'POST'});location.href='/enter'};document.getElementById('save-settings').onclick=async()=>{try{await api('/api/admin/settings',{method:'POST',body:{playlist:document.getElementById('playlist').value}});toast('Плейлист сохранён')}catch(e){toast(e.message,true)}};document.getElementById('spotify-connect').onclick=async()=>{try{let d=await api('/api/admin/spotify/start',{method:'POST'});location.href=d.url}catch(e){toast(e.message,true)}};document.getElementById('spotify-disconnect').onclick=async()=>{try{await api('/api/admin/spotify/disconnect',{method:'POST'});document.getElementById('spotify-state').textContent='Не подключён';toast('Spotify отключён')}catch(e){toast(e.message,true)}};window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});refresh().catch(e=>toast(e.message,true));api('/api/admin/settings').then(d=>document.getElementById('playlist').value=d.playlist).catch(e=>toast(e.message,true));
})();
