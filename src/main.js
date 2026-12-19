import './style.css';
import {rgb,toHex,mix,hexA,lum,rgb2hsl,hsl2hex} from './lib/color.js';
import {parseH,serH,isCJK,isPunctuation,splitTokenPunctuation} from './lib/richtext.js';
import {LG} from './data/logos.js';
import {initTimeline} from './timeline.js';
import {initEditor} from './editor/editor.js';
import {loadSettings,clearSettings,createDebouncedSaver} from './lib/storage.js';
import {extractWaveformPeaks} from './lib/waveform.js';
import {getSubtitleMotion} from './lib/subtitle-anim.js';
import {COLOR_PRESETS,getVideoFilterString,drawVignette} from './lib/video-fx.js';
import {getLanguage,getLayoutCoordinates,loadLanguageFont,multiLangWrap,multiLangHwrap,detectTextDirection} from './lib/i18n-templates.js';
import {analyzeGamingNewsImage,getAiConfig,saveAiConfig} from './lib/ai-agent.js';
import {
  getPublisherConfig,
  savePublisherConfig,
  sendSocialWebhook,
  prepareQuickPublish,
  formatPlatformCaption,
  sharePostViaWebShare,
  buildSocialShareUrls
} from './lib/social-publish.js';
import {createProjectBundle,parseProjectBundle,bundleToBlob} from './lib/project-io.js';
import {
  initTabsState,
  getActiveTab,
  switchTabState,
  addTabState,
  closeTabState,
  duplicateTabState,
  renameTabState,
  updateActiveTabBundle,
  saveTabsState,
  loadTabsState,
  clearTabsState,
  createEmptyProjectBundle
} from './lib/project-tabs.js';
import {fetchOpenRouterModels,filterAndRankFreeModels,CURATED_FREE_MODELS} from './lib/openrouter-models.js';
import {STUDIO_TOOLS_REGISTRY,executeStudioAction} from './lib/studio-tools.js';
import {computeArrangementLayout} from './lib/card-layout.js';
import {getUiStrings} from './lib/ui-i18n.js';
import {
  createDefaultTimelineState,
  createVideoClip,
  createAudioClip,
  getActiveClipsAtTime,
  isAnySoloActive,
  serializeTimelineState,
  deserializeTimelineState,
  addClipsBatch,
  getOrCreateAvailableTrack,
  findClip
} from './lib/multitrack-state.js';
import {getActiveCaptionAtTime} from './lib/caption-clips.js';
import {MultiAudioMixer} from './lib/audio-mixer.js';
import {compositeVideoLayers, computeClipPlacement, sortVideoClipsByLayer} from './lib/video-compositor.js';
import {
  DIMENSION_PRESETS,
  parseDimensionValue,
  findMatchingPresetKey,
  formatAspectRatioString,
  swapDimensions,
  clampDimensions,
  computeLayoutOffsets
} from './lib/canvas-dimensions.js';
import {
  DEFAULT_TEMPLATE_ELEMENT,
  createDefaultTemplateElementsState,
  clampElementOffset,
  clampElementScale,
  computeElementBoundingBox,
  hitTestTemplateElement,
  resetTemplateElement,
  resetAllTemplateElements,
  serializeTemplateElements,
  deserializeTemplateElements,
  toggleElementSelection,
  selectAllTemplateElements,
  clearTemplateSelection,
  isElementSelected,
  computeGroupBoundingBox,
  applyGroupDelta,
  resetGroupElements
} from './lib/template-elements.js';
import {
  getTemplateOverlayDuration,
  getChromaFillStyle,
  getExportMimeType,
  formatDurationDisplay,
  resolveTemplateVideoExportConfig,
  shouldDrawSelectionGizmos
} from './lib/template-video-export.js';
import {
  OUTRO_EFFECTS,
  OUTRO_TRANSITIONS,
  createDefaultOutroConfig,
  clampOutroDuration,
  computeOutroExportDuration,
  isOutroActiveAtTime,
  getOutroProgressAtTime,
  renderOutroFrame,
  serializeOutroConfig,
  deserializeOutroConfig
} from './lib/outro-engine.js';


const $=i=>document.getElementById(i),cv=$('cv'),x=cv.getContext('2d');
let W=1080,H=1350,TO=0,BO=0;
const FM=()=>+$('bw').value;
addEventListener('error',e=>{$('msg').textContent='Error: '+(e.message||'Unknown')});
addEventListener('unhandledrejection',e=>{$('msg').textContent='Error: '+((e.reason&&e.reason.message)||e.reason)});
{let tm;new MutationObserver(()=>{clearTimeout(tm);if($('msg').textContent)tm=setTimeout(()=>{$('msg').textContent=''},9000)}).observe($('msg'),{childList:true,characterData:true,subtree:true})}
const _initStored = loadSettings();
let curLang=(_initStored && _initStored.lang) || 'en',langSpec=getLanguage(curLang),F=langSpec.font;const vd=document.createElement('video');vd.playsInline=true;
let logo=null,logoDataUrl=null,mediaDataUrl=null,EX=0,REC=0,AC,GN,DS,EG,TL=null,ED=null,selSeg=0,lastH=null,segs=[{t:0,h:'MASSIVE LEAK REVEALS *OFFICIAL LAUNCH* DATE FOR GTA 6!',d:'Rockstar confirms reveal trailer coming soon\nNext-gen graphics & groundbreaking physics engine'}];
let projectTabsState=null,isSwitchingTab=false;
let multitrackState=createDefaultTimelineState();
const audioMixer=new MultiAudioMixer();
const saveDraftDebounced=createDebouncedSaver(400);
let templateElementsState=createDefaultTemplateElementsState();
let selectedTemplateElementIds=new Set(['brand']);
let selectedTemplateElementId='brand';
let templateDragState=null;
const currentTemplateBoxes={};
let templateOverlayExportConfig=null;
let outroState = createDefaultOutroConfig();
let isPreviewingOutro = false;
let previewOutroAnimId = null;

async function setLanguage(langId, userInitiated = true){
  curLang = langId;
  langSpec = getLanguage(curLang);
  F = langSpec.font;
  if($('langSel') && $('langSel').value !== curLang) $('langSel').value = curLang;
  if($('edLangBar')){
    $('edLangBar').querySelectorAll('.lang-btn').forEach(b => {
      b.classList.toggle('on', b.dataset.lang === curLang);
    });
  }
  document.documentElement.lang = langSpec.id;
  document.documentElement.dir = langSpec.dir;

  // Update chrome translations
  applyUiLanguage(curLang);

  if(userInitiated){
    const curTag = $('tg').value.trim();
    const defaultTags = ['عاجل', 'BREAKING', 'URGENTE', 'ÚLTIMA HORA', 'ताज़ा खबर', '快讯', 'خبر جديد', ''];
    if(defaultTags.includes(curTag)){
      $('tg').value = langSpec.defaultTag || langSpec.tag;
    }
    const defaultHeadlines = [
      'عنوان *الخبر* هنا!',
      'تسريب ضخم يكشف عن *موعد إطلاق* لعبة GTA 6 المرتقبة!',
      'MASSIVE LEAK REVEALS *OFFICIAL LAUNCH* DATE FOR GTA 6!',
      'VAZAMENTO REVELA DATA DE *LANÇAMENTO OFICIAL* DE GTA 6!',
      '¡FILTRACIÓN REVELA LA *FECHA OFICIAL* DE GTA 6!',
      'GTA 6 की *रिलीज़ तारीख* का बड़ा खुलासा हुआ!',
      '重大爆料！《GTA 6》*官方发售日*正式曝光！'
    ];
    if(segs.length > 0 && defaultHeadlines.includes(segs[0].h.trim())){
      segs[0].h = langSpec.sample?.h || segs[0].h;
      segs[0].d = langSpec.sample?.d || segs[0].d;
      rs();
    }
  }
  if($('ff')){
    const primaryFont = langSpec.font.split(',')[0].replace(/['"]/g, '').trim();
    const found = Array.from($('ff').options).some(o => o.value.toLowerCase() === primaryFont.toLowerCase());
    if(found) $('ff').value = primaryFont;
  }
  try {
    await loadLanguageFont(curLang);
  } catch {
    /* fallback font loaded */
  }
  rs();
  notifyChange();
}

function applyUiLanguage(langId) {
  const ui = getUiStrings(langId);

  // Tabs
  if ($('tImg')) $('tImg').textContent = ui.tabs.image;
  if ($('tVid')) $('tVid').textContent = ui.tabs.video;
  if ($('tEdit')) $('tEdit').textContent = ui.tabs.photoEditor;

  // Top action buttons
  if ($('btnAiAgent')) $('btnAiAgent').textContent = ui.topActions.aiAgent;
  if ($('btnPublish')) $('btnPublish').textContent = ui.topActions.publish;
  if ($('btnSaveProj')) $('btnSaveProj').textContent = ui.topActions.saveProj;
  if ($('btnCopy')) $('btnCopy').textContent = ui.topActions.copy;
  if ($('ex')) $('ex').textContent = ui.topActions.export;
  if ($('btnExportTemplateVideo')) $('btnExportTemplateVideo').textContent = ui.topActions.exportTemplate || '🎬 تصدير القالب كفيديو';
  if ($('btnExportTemplateVideoSidebar')) $('btnExportTemplateVideoSidebar').textContent = ui.topActions.exportTemplate || '🎬 تصدير القالب كفيديو';
  if ($('btnHelp')) $('btnHelp').title = ui.topActions.help;

  // File label
  const openLbl = document.querySelector('.btn-file-lbl');
  if (openLbl) {
    const inputChild = $('loadProjInput');
    openLbl.innerHTML = '';
    openLbl.appendChild(document.createTextNode(ui.topActions.openProj));
    if (inputChild) openLbl.appendChild(inputChild);
  }

  // Export options
  if ($('exRes')) {
    if ($('exRes').options[0]) $('exRes').options[0].textContent = ui.topActions.res1x;
    if ($('exRes').options[1]) $('exRes').options[1].textContent = ui.topActions.res2x;
  }

  // Fit buttons
  if ($('fitC')) $('fitC').textContent = ui.sidebar.fitContain;
  if ($('fitF')) $('fitF').textContent = ui.sidebar.fitCover;
  if ($('fitS')) $('fitS').textContent = ui.sidebar.fitStretch;

  // Distribution buttons & labels
  if ($('rz')) $('rz').textContent = ui.sidebar.applyResize;
  if ($('rst')) $('rst').textContent = ui.sidebar.resetStyle;
  if ($('ad')) $('ad').textContent = ui.sidebar.addSegment;
  if ($('rm')) $('rm').textContent = ui.sidebar.removeSegment;
  if ($('lblGlowOpacity') && ui.sidebar.glowOpacity) $('lblGlowOpacity').textContent = ui.sidebar.glowOpacity;
  if ($('lblFm') && ui.sidebar.canvasDimensions) $('lblFm').textContent = ui.sidebar.canvasDimensions;
  if ($('lblDimW') && ui.sidebar.dimWidth) $('lblDimW').textContent = ui.sidebar.dimWidth;
  if ($('lblDimH') && ui.sidebar.dimHeight) $('lblDimH').textContent = ui.sidebar.dimHeight;
  if ($('btnDimSwap') && ui.sidebar.swapOrientation) $('btnDimSwap').title = ui.sidebar.swapOrientation;
  if ($('btnDimApply') && ui.sidebar.applyDimensions) $('btnDimApply').title = ui.sidebar.applyDimensions;
  if ($('lblDimLock') && ui.sidebar.lockRatio) $('lblDimLock').textContent = ui.sidebar.lockRatio;
  if ($('lblVidExportFmt') && ui.sidebar.videoExportFormat) $('lblVidExportFmt').textContent = ui.sidebar.videoExportFormat;
  if ($('sumTemplateElements') && (ui.sidebar.templateElementsSection || ui.sidebar.templateElements?.title)) {
    $('sumTemplateElements').textContent = ui.sidebar.templateElements?.title || ui.sidebar.templateElementsSection;
  }
  if ($('lblTplInteractiveMode') && ui.sidebar.tplInteractiveMode) $('lblTplInteractiveMode').textContent = ui.sidebar.tplInteractiveMode;
  if ($('lblTplSelectElem') && ui.sidebar.tplSelectElem) $('lblTplSelectElem').textContent = ui.sidebar.tplSelectElem;
  if ($('tplGroupHint') && ui.sidebar.tplGroupMode) $('tplGroupHint').textContent = ui.sidebar.tplGroupMode;
  if ($('lblTplGroupNudge') && ui.sidebar.tplGroupNudge) $('lblTplGroupNudge').textContent = ui.sidebar.tplGroupNudge;
  if ($('btnResetTplGroup') && ui.sidebar.tplResetGroup) $('btnResetTplGroup').textContent = ui.sidebar.tplResetGroup;
  if ($('btnDeselectAllTpl') && ui.sidebar.tplDeselectAll) $('btnDeselectAllTpl').textContent = ui.sidebar.tplDeselectAll;

  // Sidebar section summaries
  const summaries = document.querySelectorAll('aside.side details.grp > summary');
  if (summaries[0]) summaries[0].textContent = ui.sidebar.mediaSection;
  if (summaries[1]) summaries[1].textContent = ui.sidebar.videoFxSection;
  if (summaries[2]) summaries[2].textContent = ui.sidebar.channelsSection;
  if (summaries[3]) summaries[3].textContent = ui.sidebar.arrangementSection;
  if (summaries[4]) summaries[4].textContent = ui.sidebar.textStyleSection;

  // Palette Hint & Buttons
  const palHint = document.querySelector('.pal-hint');
  if (palHint) palHint.textContent = ui.sidebar.palHint;
  if ($('pal')) {
    const btns = $('pal').querySelectorAll('button');
    btns.forEach(b => {
      if (b.textContent === 'لون الخبر' || b.textContent === 'Accent Color') {
        b.textContent = ui.sidebar.palAccentBtn;
      } else if (b.textContent === 'عادي' || b.textContent === 'Default') {
        b.textContent = ui.sidebar.palDefaultBtn;
      }
    });
  }

  // Update publishing modal elements if open/present
  if ($('pubModalTitle')) $('pubModalTitle').textContent = ui.publishModal.title;
  if ($('pubModalSub')) $('pubModalSub').textContent = ui.publishModal.subtitle;
  if ($('btnFmtTwitter')) $('btnFmtTwitter').textContent = ui.publishModal.presets.twitter;
  if ($('btnFmtInstagram')) $('btnFmtInstagram').textContent = ui.publishModal.presets.instagram;
  if ($('btnFmtFacebook')) $('btnFmtFacebook').textContent = ui.publishModal.presets.facebook;
  if ($('btnFmtGeneral')) $('btnFmtGeneral').textContent = ui.publishModal.presets.general;
  if ($('btnCopyPubCaption')) $('btnCopyPubCaption').textContent = ui.publishModal.btnCopyCaption;
  if ($('btnSyncPubCaption')) $('btnSyncPubCaption').textContent = ui.publishModal.btnSyncCaption;
  if ($('btnPostX')) $('btnPostX').textContent = ui.publishModal.btnPostX;
  if ($('btnCopyTweetOnly')) $('btnCopyTweetOnly').textContent = ui.publishModal.btnCopyX;
  if ($('btnPostInstagram')) $('btnPostInstagram').textContent = ui.publishModal.btnPostIG;
  if ($('btnPostFacebook')) $('btnPostFacebook').textContent = ui.publishModal.btnPostFB;
  if ($('btnWebShare')) $('btnWebShare').textContent = ui.publishModal.btnWebShare;
  if ($('btnDispatchWebhook')) $('btnDispatchWebhook').textContent = ui.publishModal.btnDispatchWebhook;

  // Workspace multi-project tabs
  if ($('lblNewTab') && ui.workspaceTabs?.newTab) $('lblNewTab').textContent = ui.workspaceTabs.newTab;
  if ($('lblDupActive') && ui.workspaceTabs?.duplicate) $('lblDupActive').textContent = ui.workspaceTabs.duplicate;
  if ($('lblOpenNewTab') && ui.workspaceTabs?.openInNewTab) $('lblOpenNewTab').textContent = ui.workspaceTabs.openInNewTab;
  if (projectTabsState) renderWorkspaceTabs();
}

if($('langSel')){
  $('langSel').addEventListener('change', e => {
    setLanguage(e.target.value, true);
  });
}
if($('edLangBar')){
  $('edLangBar').addEventListener('click', e => {
    const btn = e.target.closest('.lang-btn');
    if(btn && btn.dataset.lang){
      setLanguage(btn.dataset.lang, true);
    }
  });
}
let arrState = {
  layout: 'auto',
  density: 'auto',
  cardHeight: 50,
  align: 'center',
  yOffset: 0,
  gap: 6,
};

function initArrangementControls(){
  if ($('arrLayout')) {
    $('arrLayout').onchange = e => {
      arrState.layout = e.target.value;
      notifyChange();
    };
  }
  if ($('arrDensity')) {
    $('arrDensity').onchange = e => {
      arrState.density = e.target.value;
      if ($('arrCustomRow')) {
        $('arrCustomRow').style.display = arrState.density === 'custom' ? 'block' : 'none';
      }
      notifyChange();
    };
  }
  if ($('arrCardHeight')) {
    $('arrCardHeight').oninput = e => {
      arrState.cardHeight = +e.target.value;
      if ($('arrCardHeightVal')) $('arrCardHeightVal').textContent = e.target.value;
      notifyChange();
    };
  }
  if ($('arrAlignRow')) {
    $('arrAlignRow').addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (btn && btn.dataset.align) {
        arrState.align = btn.dataset.align;
        $('arrAlignRow').querySelectorAll('button').forEach(b => {
          b.classList.toggle('on', b === btn);
        });
        notifyChange();
      }
    });
  }
  if ($('arrYOffset')) {
    $('arrYOffset').oninput = e => {
      arrState.yOffset = +e.target.value;
      if ($('arrYOffsetVal')) $('arrYOffsetVal').textContent = e.target.value;
      notifyChange();
    };
  }
  if ($('arrGap')) {
    $('arrGap').oninput = e => {
      arrState.gap = +e.target.value;
      if ($('arrGapVal')) $('arrGapVal').textContent = e.target.value;
      notifyChange();
    };
  }
}
initArrangementControls();

function getLogoDataUrl(){
  if(logoDataUrl) return logoDataUrl;
  if(!logo) return null;
  if(logo.src && logo.src.startsWith('data:')) return logo.src;
  try {
    const w = logo.naturalWidth || logo.width || 120;
    const h = logo.naturalHeight || logo.height || 120;
    if(!w || !h) return null;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const cx = c.getContext('2d');
    cx.drawImage(logo, 0, 0);
    return c.toDataURL('image/png');
  } catch(e) {
    console.warn('Failed to serialize logo:', e);
    return null;
  }
}

function getMediaDataUrl(){
  if(mediaDataUrl) return mediaDataUrl;
  const src = curMedia();
  if(!src) return null;
  if(src.src && src.src.startsWith('data:')) return src.src;
  try {
    const w = src.videoWidth || src.naturalWidth || src.width;
    const h = src.videoHeight || src.naturalHeight || src.height;
    if(!w || !h) return null;
    const c = document.createElement('canvas');
    let tw = w, th = h;
    const maxDim = 2560;
    if(tw > maxDim || th > maxDim){
      if(tw > th){ th = Math.round((th * maxDim) / tw); tw = maxDim; }
      else { tw = Math.round((tw * maxDim) / th); th = maxDim; }
    }
    c.width = tw; c.height = th;
    const cx = c.getContext('2d');
    cx.drawImage(src, 0, 0, tw, th);
    return c.toDataURL('image/webp', 0.92);
  } catch(e) {
    console.warn('Failed to serialize media:', e);
    return null;
  }
}

function getDraftData(){
  return {
    lang:curLang,
    w: W,
    h: H,
    videoExportFormat: $('vExFmt')?.value || 'mp4',
    nm:$('nm').value,tg:$('tg').value,hd:$('hd').value,sr:$('sr').value,cc:P,
    fm:$('fm').value,bw:$('bw').value,bl:$('bl').checked,tf:$('tf').checked,
    lk:$('lk').checked,sf:$('sf').checked,
    platforms:{pc:$('p_pc').checked,ps:$('p_ps').checked,xb:$('p_xb').checked,sw:$('p_sw').checked},
    ord:ord.slice(),
    style:{hc:ST.hc,dc:ST.dc,bc:ST.bc,bo:ST.bo,go:ST.go,hs:ST.hs,hf:$('hf').checked,hl:$('hl').value,ff:$('ff').value,sl:ST.sl.slice()},
    segs:segs.map(s=>({t:s.t,h:s.h,d:s.d})),
    arrangement:{
      layout: arrState.layout,
      density: arrState.density,
      cardHeight: arrState.cardHeight,
      align: arrState.align,
      yOffset: arrState.yOffset,
      gap: arrState.gap,
    },
    mediaTransform:{
      scx: $('scx')?.value,
      scy: $('scy')?.value,
      px: $('px')?.value,
      py: $('py')?.value,
      fit: FK[mode]
    },
    timelineState: serializeTimelineState(TL ? TL.getState() : multitrackState),
    templateElements: serializeTemplateElements(templateElementsState),
    outro: serializeOutroConfig(outroState)
  };
}
function captureCurrentActiveBundle(){
  const currentDraft = getDraftData();
  const mData = getMediaDataUrl();
  const lData = getLogoDataUrl();
  const activeTab = getActiveTab(projectTabsState);
  const currentTitle = activeTab?.title || $('nm')?.value || 'New Project';
  const edState = (typeof ED !== 'undefined' && ED && typeof ED.serializeState === 'function')
    ? ED.serializeState()
    : null;

  const bundle = createProjectBundle({
    title: currentTitle,
    lang: curLang,
    mode,
    settings: currentDraft
  }, mData, lData);

  bundle.editor = edState;
  return bundle;
}

function syncCurrentTabState(){
  if(!projectTabsState || isSwitchingTab) return;
  const bundle = captureCurrentActiveBundle();
  projectTabsState = updateActiveTabBundle(projectTabsState, bundle);
  saveTabsState(projectTabsState);
}

const saveTabsDebounced = (function(delayMs = 450) {
  let timer = null;
  return function() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      syncCurrentTabState();
    }, delayMs);
  };
})();

function notifyChange(){
  saveDraftDebounced(getDraftData);
  saveTabsDebounced();
}

function wrap(t,font,max){return multiLangWrap(t, font, max, x, curLang);}
function hwrap(t,fs,max){return multiLangHwrap(t, fs, max, F, x, curLang);}
function poly(a,b,w,h,c,r){x.beginPath();x.moveTo(a+c,b);x.lineTo(a+w,b);x.lineTo(a+w,b+h-c);x.lineTo(a+w-c,b+h);x.lineTo(a,b+h);x.lineTo(a,b+c);x.closePath()}
let P='#7c6fff',P2='#a79fff';const BG='#07070f';
function icon(cx,cy){x.save();x.fillStyle=P;x.shadowColor=P;x.shadowBlur=16;x.beginPath();x.moveTo(cx-36,cy+38);x.lineTo(cx-30,cy-6);x.bezierCurveTo(cx-30,cy-46,cx+30,cy-46,cx+30,cy-6);x.lineTo(cx+36,cy+38);x.closePath();x.fill();x.shadowBlur=0;
 x.fillStyle=BG;x.beginPath();x.ellipse(cx,cy+4,18,22,0,0,7);x.fill();x.fillStyle='#fff';x.shadowColor='#fff';x.shadowBlur=8;x.fillRect(cx-12,cy,9,5);x.fillRect(cx+3,cy,9,5);x.restore()}
function setAccent(h){
  P=h;
  P2=mix(h,'#ffffff',.35);
  if($('cc')) $('cc').value=h;
  if($('pal')){
    const btn = Array.from($('pal').querySelectorAll('button')).find(b => b.textContent === 'لون الخبر');
    if(btn){
      btn.style.background = h;
      btn.style.color = lum(h) > .6 ? '#07070f' : '#fff';
    }
  }
  if($('hf')?.checked){
    ST.hl = null;
    if($('hl')) $('hl').value = P2;
  }
  notifyChange();
}
const PL=['pc','ps','xb','sw'],PD={},place={};let ord=PL.slice();

PL.forEach(k=>PD[k]=new Path2D(LG[k].d));
function shuffle(){ord=PL.slice().sort(()=>Math.random()-.5);PL.forEach(k=>place[k]={r:Math.random()*20-10});notifyChange()}
function plogo(k,cx,cy,r){const g=LG[k],sc=84/Math.max(g.w,g.h);x.save();x.translate(cx,cy);x.rotate(r*Math.PI/180);x.scale(sc,sc);x.translate(-g.w/2,-g.h/2);x.fillStyle='#fff';x.shadowColor=P;x.shadowBlur=16;x.fill(PD[k]);x.restore()}
shuffle();$('sh').onclick=shuffle;
['#7c6fff','#ff4d5e','#ff9a2e','#ffd23f','#2ee59d','#28d7ff','#ff5fc4'].forEach(c=>{const i=document.createElement('i');i.style.background=c;i.onclick=()=>{$('au').checked=false;setAccent(c)};$('sw').appendChild(i)});
$('cc').oninput=e=>{$('au').checked=false;setAccent(e.target.value)};
$('lg').onchange=e=>{const f=e.target.files&&e.target.files[0];if(!f)return;const reader=new FileReader();reader.onload=()=>{logoDataUrl=reader.result;const i=new Image();i.onload=()=>{logo=i;notifyChange()};i.src=logoDataUrl};reader.readAsDataURL(f)};
const clamp=p=>Math.max(0,Math.min(1,p)),ease=p=>1-Math.pow(1-p,3),fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const getTimelineDuration = () => {
  const activeMtState = (typeof TL !== 'undefined' && TL && TL.getState) ? TL.getState() : multitrackState;
  const mtDur = activeMtState?.duration || 0;
  const vdDur = (vd && Number.isFinite(vd.duration) && vd.duration > 0) ? vd.duration : 0;
  return Math.max(vdDur, mtDur, 10);
};
const tout = () => {
  const val = +$('to')?.value;
  if (val > 0) return val;
  return getTimelineDuration();
};

let timelineTime = 0;
let isTimelinePlaying = false;
let lastLoopTimestamp = performance.now();

function seekTimeline(newTime) {
  const maxD = getTimelineDuration();
  timelineTime = Math.max(0, Math.min(maxD, Number(newTime) || 0));
  if (vd.src && vd.duration > 0) {
    const vdTarget = Math.min(timelineTime, vd.duration);
    if (Math.abs((vd.currentTime || 0) - vdTarget) > 0.05) {
      vd.currentTime = vdTarget;
    }
  }
  syncMultitrackPlayback(timelineTime, isTimelinePlaying);
  draw(timelineTime);
  if ($('sc') && document.activeElement !== $('sc')) {
    $('sc').max = maxD;
    $('sc').value = timelineTime;
  }
  if ($('tm')) $('tm').textContent = fmt(timelineTime) + ' / ' + fmt(maxD);
  if (typeof TL !== 'undefined' && TL) TL.tick(timelineTime, isTimelinePlaying);
}

async function togglePlay(forcePlay = null) {
  if (mode !== 'video') setMode('video');
  aud();
  if (audioMixer) {
    try { await audioMixer.resume(); } catch { /* ignore */ }
  }
  attachAllMultitrackAudioSources();

  const totalDur = tout();
  const shouldPlay = forcePlay !== null ? forcePlay : !isTimelinePlaying;

  if (shouldPlay) {
    const tin = +$('ti')?.value || 0;
    if (timelineTime >= totalDur - 0.05 || timelineTime < tin) {
      timelineTime = tin;
    }
    isTimelinePlaying = true;
    lastLoopTimestamp = performance.now();
    if ($('pp')) $('pp').textContent = '⏸ إيقاف';

    if (vd.src && vd.duration > 0 && timelineTime < vd.duration) {
      vd.currentTime = timelineTime;
      vd.play().catch(() => {});
    }
    syncMultitrackPlayback(timelineTime, true);
  } else {
    isTimelinePlaying = false;
    if ($('pp')) $('pp').textContent = '▶ تشغيل';
    if (vd.src && !vd.paused) {
      vd.pause();
    }
    syncMultitrackPlayback(timelineTime, false);
  }
}
function aud(){
  if(!AC){
    audioMixer.init();
    AC = audioMixer.audioContext;
    GN = audioMixer.masterGain;
    DS = audioMixer.recordDestination;
    if(vd && vd.src) {
      audioMixer.attachTrackSource('clip_v1_base', vd, 'v1');
    }
    applyVol();
  }
  if(audioMixer && audioMixer.audioContext && audioMixer.audioContext.state === 'suspended'){
    audioMixer.resume();
  }
  attachAllMultitrackAudioSources();
}
function attachAllMultitrackAudioSources(){
  if(!multitrackState || !multitrackState.tracks) return;
  if(!AC){
    audioMixer.init();
    AC = audioMixer.audioContext;
    GN = audioMixer.masterGain;
    DS = audioMixer.recordDestination;
  }
  Object.values(multitrackState.tracks).forEach(trk => {
    (trk.clips || []).forEach(clip => {
      const el = clip.videoElement || clip.audioElement;
      if (el && !audioMixer.sources.has(clip.id)) {
        audioMixer.attachTrackSource(clip.id, el, clip.trackId);
      }
    });
  });
}
function applyVol(){
  const v = $('mute').checked ? 0 : +$('vol').value;
  multitrackState.masterVolume = v;
  multitrackState.masterMute = $('mute').checked;
  if(audioMixer && audioMixer.masterGain && !REC) audioMixer.masterGain.gain.value = v;
}
['mute','vol'].forEach(k=>$(k).addEventListener('input',applyVol));
$('vf').onchange=e=>{
  const f=e.target.files[0];
  if(f){
    const u=URL.createObjectURL(f);
    vd.src=u;
    setMode('video');
    extractWaveformPeaks(u).then(peaks=>{if(TL&&peaks)TL.setWaveform(peaks)}).catch(()=>{});
  }
};
vd.onloadedmetadata=()=>{
  $('sc').max=vd.duration;
  $('ti').value=0;
  $('to').value=+vd.duration.toFixed(1);
  vd.currentTime=0;
  FK.video='contain';
  fitMedia('contain');

  // Sync V1 and A1 base clips in multitrackState
  const d = vd.duration || 10;
  const v1Clip = createVideoClip('v1', {
    id: 'clip_v1_base',
    name: 'Main Video',
    start: 0,
    duration: d,
    sourceDuration: d,
    src: vd.src,
    videoElement: vd,
    transform: { layout: 'fit', scale: 1.0, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' }
  });
  const a1Clip = createAudioClip('a1', {
    id: 'clip_a1_base',
    name: 'Video Audio',
    start: 0,
    duration: d,
    sourceDuration: d,
    src: vd.src,
    audioElement: vd
  });
  if (!multitrackState.tracks) multitrackState.tracks = {};
  if (!multitrackState.tracks.v1) {
    multitrackState.tracks.v1 = { id: 'v1', type: 'video', name: 'V1 (Main Video)', visible: true, mute: false, solo: false, volume: 1.0, clips: [] };
  }
  if (!multitrackState.tracks.a1) {
    multitrackState.tracks.a1 = { id: 'a1', type: 'audio', name: 'A1 (Video Audio)', mute: false, solo: false, volume: 1.0, clips: [] };
  }
  multitrackState.tracks.v1.clips = [v1Clip];
  multitrackState.tracks.a1.clips = [a1Clip];
  multitrackState.duration = Math.max(multitrackState.duration, d);
  multitrackState.timeOut = +vd.duration.toFixed(1);

  if (AC) {
    audioMixer.attachTrackSource('clip_v1_base', vd, 'v1');
  }

  if(TL){
    TL.setState(multitrackState);
    TL.fit();
  }
  genThumbs();
};
$('pp').onclick=()=>togglePlay();
vd.onplay=()=>{if(!isTimelinePlaying)isTimelinePlaying=true;if($('pp'))$('pp').textContent='⏸ إيقاف';};
vd.onpause=()=>{if(isTimelinePlaying&&(!vd.src||timelineTime>=(vd.duration||0))){/* virtual playback continues */}else if(isTimelinePlaying&&vd.currentTime>=tout()-0.05){togglePlay(false);}};
$('sc').oninput=()=>seekTimeline(+$('sc').value);
$('bIn').onclick=()=>{$('ti').value=timelineTime.toFixed(1);if(TL)TL.layout();};
$('bOut').onclick=()=>{$('to').value=timelineTime.toFixed(1);if(TL)TL.layout();};
['ti','to'].forEach(k=>$(k).addEventListener('input',()=>{if(TL)TL.layout()}));
if($('vSpeed'))$('vSpeed').onchange=()=>{vd.playbackRate=+($('vSpeed').value)||1;vd.preservesPitch=true};
if($('vPreset'))$('vPreset').onchange=()=>{
  const p=COLOR_PRESETS[$('vPreset').value];
  if(p){
    $('vBright').value=p.bright;
    $('vContrast').value=p.contrast;
    $('vSat').value=p.sat;
    $('vVignette').value=p.vignette;
  }
};
function setSel(i){
  selSeg=i;
  const cs=document.querySelectorAll('#sg .sgc');
  cs.forEach((c,n)=>c.classList.toggle('sel',n===i));
  if(cs[i]&&mode==='video')$('sg').scrollTop=Math.max(0,cs[i].offsetTop-8);
  if(segs[i]){
    seekTimeline(segs[i].t);
  }
  if(TL){
    TL.layout();
    if(mode==='video'&&TL.selectTextClip)TL.selectTextClip(i);
  }
}
function rs(fullRebuild = true){
  if(fullRebuild === false){
    draw(timelineTime);
    notifyChange();
    return;
  }
  const L=$('sg');
  if(!L)return;
  L.innerHTML='';
  segs.sort((a,b)=>a.t-b.t);
  selSeg=Math.min(selSeg,segs.length-1);
  const isEn = curLang !== 'ar';
  const startsAtTxt = isEn ? 'Starts at' : 'يبدأ عند';
  const secTxt = isEn ? 's' : 'ثانية';
  const hHolder = isEn ? 'Headline text (use *word* or {1|word} for colors)...' : 'عنوان الخبر (استخدم *كلمة* أو {1|كلمة} للتلوين)...';
  const dHolder = isEn ? 'Details lines (one per line)...' : 'تفاصيل الخبر (سطر لكل نقطة)...';
  segs.forEach((s,i)=>{
    const d=document.createElement('div');
    d.className='sgc'+(i===selSeg?' sel':'');
    d.innerHTML=`<div class="r"><span>${startsAtTxt}</span><input type="number" step="0.1" min="0" data-k="t"><span>${secTxt}</span><b>✕</b></div><input type="text" data-k="h" dir="auto" placeholder="${hHolder}"><textarea data-k="d" dir="auto" placeholder="${dHolder}"></textarea>`;
    d.querySelectorAll('[data-k]').forEach(el=>{
      const k=el.dataset.k;
      el.value=s[k];
      el.oninput=()=>{
        s[k]=k==='t'?(+el.value||0):el.value;
        if(k==='h'&&TL)TL.render();
        if(TL&&i===selSeg){
          if(k==='h'&&$('ciTextHead')&&$('ciTextHead')!==document.activeElement)$('ciTextHead').value=s.h;
          if(k==='d'&&$('ciTextDetails')&&$('ciTextDetails')!==document.activeElement)$('ciTextDetails').value=s.d;
        }
        draw(timelineTime);
        notifyChange();
      };
      if(k==='t')el.onchange=()=>{
        s.t=+el.value||0;
        rs(true);
        seekTimeline(s.t);
        notifyChange();
      };
      if(k==='h')el.onfocus=()=>{lastH=el;};
    });
    d.addEventListener('focusin',()=>{
      if(selSeg!==i)setSel(i);
    });
    d.querySelector('b').onclick=()=>{
      if(segs.length>1){
        segs.splice(i,1);
        rs(true);
        if(TL)TL.render();
        notifyChange();
      }
    };
    L.appendChild(d);
  });
  if(!lastH||!lastH.isConnected)lastH=L.querySelector('[data-k="h"]');
  if(TL)TL.render();
  draw(timelineTime);
}
function splitAt(){
  const t=+(timelineTime||0).toFixed(2);
  if(segs.some(q=>Math.abs(q.t-t)<0.05))return;
  const cur=segs.filter(q=>q.t<=t).pop()||segs[0];
  segs.push({t,h:cur.h,d:cur.d});
  rs(true);
  setSel(segs.findIndex(q=>q.t===t));
  notifyChange();
}
function removeSel(){
  if(segs.length<2)return;
  segs.splice(selSeg,1);
  selSeg=Math.max(0,selSeg-1);
  rs(true);
  setSel(selSeg);
  notifyChange();
}
$('ad').onclick=splitAt;
const redraw=()=>{draw(timelineTime);};
const ST={hc:'#ffffff',hl:null,dc:'#ffffff',bc:'#07070f',bo:.92,go:0.8,hs:88};
function stup(){
  ST.hc=$('hc').value;
  ST.dc=$('dc').value;
  ST.bc=$('bc').value;
  ST.bo=+$('bo').value;
  ST.go=$('go')?(+$('go').value/100):0.8;
  if($('goVal'))$('goVal').textContent=`${Math.round(ST.go*100)}%`;
  ST.hs=+$('hs').value;
  ST.hl=$('hf').checked?null:$('hl').value;
  notifyChange();
}
['hc','hl','dc','bc','bo','go','hs','hf'].forEach(k=>{
  const el=$(k);
  if(el)el.addEventListener('input',()=>{if(k==='hl')$('hf').checked=false;stup();redraw()});
});
$('ff').onchange=()=>{const n=$('ff').value;F="'"+n+"', Cairo, Tahoma, Arial, sans-serif";Promise.all([document.fonts.load('900 60px "'+n+'"'),document.fonts.load('700 40px "'+n+'"')]).finally(()=>{redraw();notifyChange()})};
$('rst').onclick=()=>{
  $('hc').value=$('dc').value='#ffffff';
  $('hl').value='#a79fff';
  $('bc').value='#07070f';
  $('bo').value=.92;
  if($('go'))$('go').value=80;
  if($('goVal'))$('goVal').textContent='80%';
  $('hs').value=88;
  $('hf').checked=true;
  $('ff').value='Cairo';
  $('ff').onchange();
  templateElementsState = resetAllTemplateElements();
  selectedTemplateElementIds = new Set(['brand']);
  selectedTemplateElementId = 'brand';
  syncTemplateInspectorUI();
  stup();
  redraw();
};
stup();
[['عاجل','#ff4d5e'],['تسريب','#ff9a2e'],['إصدار','#2ee59d'],['مراجعة','#28d7ff'],['خبر جديد','#7c6fff']].forEach(([n,c])=>{const b=document.createElement('button');b.textContent=n;b.style.background=c;b.style.color=lum(c)>.6?'#07070f':'#fff';b.onclick=()=>{$('tg').value=n;if($('au'))$('au').checked=false;setAccent(c);redraw();notifyChange()};$('tp').appendChild(b)});
function colorSel(n){
  const el=lastH;
  if(!el) return;
  const a=el.selectionStart,b=el.selectionEnd,A=parseH(el.value,1);
  let hit=false;
  const splitA = [];
  A.forEach(tok => {
    splitTokenPunctuation(tok).forEach(t => splitA.push(t));
  });
  splitA.forEach(p=>{if(a===b?(p[2]<=a&&a<=p[3]):(p[3]>a&&p[2]<b)){p[1]=n;hit=true}});
  if(!hit) return;
  const newText = serH(splitA);
  el.value = newText;
  el.dispatchEvent(new Event('input',{bubbles:true}));
  try {
    el.focus();
    el.setSelectionRange(Math.min(a, newText.length), Math.min(b, newText.length));
  } catch {
    /* ignore focus errors */
  }
}
const SD=['#ff4d5e','#ffd23f','#2ee59d','#28d7ff','#ff5fc4','#ff9a2e'];ST.sl=SD.slice();
const colFor=f=>f==null?ST.hc:f==='h'?(ST.hl||P2):(ST.sl[f-1]||ST.hc);
function mkpal(){const pal=$('pal'),pk=$('pk');
 const add=(txt,bg,fg,n)=>{const b=document.createElement('button');b.textContent=txt;b.style.background=bg;b.style.color=fg;b.onmousedown=e=>e.preventDefault();b.onclick=()=>colorSel(n);pal.appendChild(b);return b};
 const bs=ST.sl.map((c,i)=>add(String(i+1),c,lum(c)>.6?'#07070f':'#fff',i+1));add('لون الخبر',P,'#fff','h');add('عادي','#2a2f52','#fff',null);
 ST.sl.forEach((c,i)=>{const k=document.createElement('input');k.type='color';k.value=c;k.style.cssText='width:38px;height:30px;padding:0';k.oninput=()=>{ST.sl[i]=k.value;bs[i].style.background=k.value;bs[i].style.color=lum(k.value)>.6?'#07070f':'#fff';redraw();notifyChange()};pk.appendChild(k)})}
mkpal();
function setCanvasDimensions(width, height, preset = null, notify = true) {
  const clamped = clampDimensions(width, height);
  W = clamped.width;
  H = clamped.height;
  cv.width = W;
  cv.height = H;

  const offsets = computeLayoutOffsets(W, H);
  TO = offsets.topOffset;
  BO = offsets.bottomOffset;

  if ($('vDimW') && +$('vDimW').value !== W) $('vDimW').value = W;
  if ($('vDimH') && +$('vDimH').value !== H) $('vDimH').value = H;

  const ratioStr = formatAspectRatioString(W, H);
  if ($('dimAspectBadge')) $('dimAspectBadge').textContent = ratioStr;
  if ($('dimResBadge')) $('dimResBadge').textContent = `${W} × ${H} px`;
  if ($('stageAspectVal')) $('stageAspectVal').textContent = `${W}×${H} (${ratioStr})`;

  const matchedPreset = preset || findMatchingPresetKey(W, H);
  if ($('fm')) {
    const targetVal = `${W}x${H}`;
    const hasWxHOption = Array.from($('fm').options).some(o => o.value === targetVal);
    const hasPresetOption = Array.from($('fm').options).some(o => o.value === matchedPreset);
    if (hasWxHOption) {
      $('fm').value = targetVal;
    } else if (hasPresetOption) {
      $('fm').value = matchedPreset;
    } else {
      $('fm').value = 'custom';
    }
  }

  if ($('dimPresetPills')) {
    $('dimPresetPills').querySelectorAll('.dim-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.preset === matchedPreset);
    });
  }

  refit();
  if (notify) notifyChange();
}

if ($('fm')) {
  $('fm').onchange = () => {
    const val = $('fm').value;
    if (val === 'custom') {
      if ($('vDimW')) $('vDimW').focus();
      return;
    }
    const parsed = parseDimensionValue(val, W, H);
    setCanvasDimensions(parsed.width, parsed.height, parsed.presetId, true);
  };
}

if ($('dimPresetPills')) {
  $('dimPresetPills').addEventListener('click', e => {
    const btn = e.target.closest('.dim-pill');
    if (!btn || !btn.dataset.preset) return;
    const p = btn.dataset.preset;
    const parsed = parseDimensionValue(p, W, H);
    setCanvasDimensions(parsed.width, parsed.height, p, true);
  });
}

if ($('btnDimSwap')) {
  $('btnDimSwap').onclick = () => {
    const sw = swapDimensions(W, H);
    setCanvasDimensions(sw.width, sw.height, null, true);
  };
}

const applyCustomDims = () => {
  const w = +$('vDimW')?.value || W;
  const h = +$('vDimH')?.value || H;
  setCanvasDimensions(w, h, 'custom', true);
};

if ($('btnDimApply')) $('btnDimApply').onclick = applyCustomDims;

if ($('vDimW')) {
  $('vDimW').addEventListener('keydown', e => { if (e.key === 'Enter') applyCustomDims(); });
  $('vDimW').addEventListener('change', () => {
    if ($('dimLockRatio')?.checked) {
      const curRatio = W / H;
      const newW = +$('vDimW').value || W;
      const newH = Math.round(newW / curRatio);
      if ($('vDimH')) $('vDimH').value = newH;
      setCanvasDimensions(newW, newH, null, true);
    } else {
      applyCustomDims();
    }
  });
}

if ($('vDimH')) {
  $('vDimH').addEventListener('keydown', e => { if (e.key === 'Enter') applyCustomDims(); });
  $('vDimH').addEventListener('change', () => {
    if ($('dimLockRatio')?.checked) {
      const curRatio = W / H;
      const newH = +$('vDimH').value || H;
      const newW = Math.round(newH * curRatio);
      if ($('vDimW')) $('vDimW').value = newW;
      setCanvasDimensions(newW, newH, null, true);
    } else {
      applyCustomDims();
    }
  });
}

if ($('btnStageAspect')) {
  $('btnStageAspect').onclick = () => {
    const fmEl = $('fm');
    if (fmEl) {
      fmEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      fmEl.focus();
    }
  };
}

if ($('vExFmt') && $('vSidebarFmt')) {
  $('vExFmt').onchange = () => { $('vSidebarFmt').value = $('vExFmt').value; notifyChange(); };
  $('vSidebarFmt').onchange = () => { $('vExFmt').value = $('vSidebarFmt').value; notifyChange(); };
}

function syncTemplateInspectorUI() {
  const count = selectedTemplateElementIds.size;
  const badgeLabels = {
    brand: curLang === 'ar' ? '🏢 الشعار والهوية' : '🏢 Brand & Logo',
    tag: curLang === 'ar' ? '🏷️ التاغ' : '🏷️ Tag Pill',
    source: curLang === 'ar' ? '📰 المصدر' : '📰 Source Badge',
    headline: curLang === 'ar' ? '📢 العنوان الرئيسي' : '📢 Main Headline',
    details: curLang === 'ar' ? '🃏 كروت التفاصيل' : '🃏 Detail Cards',
    platforms: curLang === 'ar' ? '🎮 شارات المنصات' : '🎮 Platform Badges',
    footer: curLang === 'ar' ? '⚡ التذييل' : '⚡ Footer Handle',
  };

  if ($('tplElemPills')) {
    $('tplElemPills').querySelectorAll('.tpl-pill').forEach(btn => {
      btn.classList.toggle('on', selectedTemplateElementIds.has(btn.dataset.elem));
    });
  }

  if (count >= 2) {
    if ($('tplSingleControls')) $('tplSingleControls').style.display = 'none';
    if ($('tplGroupControls')) $('tplGroupControls').style.display = 'block';
    if ($('tplVisToggleWrap')) $('tplVisToggleWrap').style.display = 'none';
    if ($('tplActiveBadge')) {
      $('tplActiveBadge').textContent = curLang === 'ar' ? `🎯 تم تحديد ${count} عناصر` : `🎯 ${count} Elements Selected`;
    }
    return;
  }

  if (count === 1) {
    selectedTemplateElementId = Array.from(selectedTemplateElementIds)[0];
    if ($('tplSingleControls')) $('tplSingleControls').style.display = 'block';
    if ($('tplGroupControls')) $('tplGroupControls').style.display = 'none';
    if ($('tplVisToggleWrap')) $('tplVisToggleWrap').style.display = 'inline-flex';

    const elem = templateElementsState[selectedTemplateElementId] || DEFAULT_TEMPLATE_ELEMENT;
    if ($('tplX')) {
      $('tplX').value = elem.xOffset || 0;
      if ($('tplXVal')) $('tplXVal').textContent = elem.xOffset || 0;
    }
    if ($('tplY')) {
      $('tplY').value = elem.yOffset || 0;
      if ($('tplYVal')) $('tplYVal').textContent = elem.yOffset || 0;
    }
    if ($('tplScale')) {
      const scPct = Math.round((elem.scale || 1.0) * 100);
      $('tplScale').value = scPct;
      if ($('tplScaleVal')) $('tplScaleVal').textContent = scPct;
    }
    if ($('tplAlign')) {
      $('tplAlign').value = elem.align || 'auto';
    }
    if ($('tplElemVisible')) {
      $('tplElemVisible').checked = elem.visible !== false;
    }
    if ($('tplActiveBadge')) {
      $('tplActiveBadge').textContent = badgeLabels[selectedTemplateElementId] || selectedTemplateElementId;
    }
    return;
  }

  // count === 0
  selectedTemplateElementId = null;
  if ($('tplSingleControls')) $('tplSingleControls').style.display = 'none';
  if ($('tplGroupControls')) $('tplGroupControls').style.display = 'none';
  if ($('tplVisToggleWrap')) $('tplVisToggleWrap').style.display = 'none';
  if ($('tplActiveBadge')) {
    $('tplActiveBadge').textContent = curLang === 'ar' ? 'لا يوجد عنصر محدد' : 'No Element Selected';
  }
}

function initTemplateElementsUI() {
  if ($('tplElemPills')) {
    $('tplElemPills').addEventListener('click', e => {
      const btn = e.target.closest('.tpl-pill');
      if (!btn) return;
      const elemId = btn.dataset.elem || 'brand';
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        selectedTemplateElementIds = toggleElementSelection(selectedTemplateElementIds, elemId);
      } else {
        selectedTemplateElementIds = new Set([elemId]);
      }
      selectedTemplateElementId = selectedTemplateElementIds.size > 0 ? Array.from(selectedTemplateElementIds)[0] : null;
      syncTemplateInspectorUI();
      draw(performance.now() / 1000);
    });
  }

  if ($('tplX')) {
    $('tplX').addEventListener('input', e => {
      const val = clampElementOffset(+e.target.value);
      if (selectedTemplateElementId && templateElementsState[selectedTemplateElementId]) {
        templateElementsState[selectedTemplateElementId].xOffset = val;
      }
      if ($('tplXVal')) $('tplXVal').textContent = val;
      draw(performance.now() / 1000);
      notifyChange();
    });
  }

  if ($('tplY')) {
    $('tplY').addEventListener('input', e => {
      const val = clampElementOffset(+e.target.value);
      if (selectedTemplateElementId && templateElementsState[selectedTemplateElementId]) {
        templateElementsState[selectedTemplateElementId].yOffset = val;
      }
      if ($('tplYVal')) $('tplYVal').textContent = val;
      draw(performance.now() / 1000);
      notifyChange();
    });
  }

  if ($('tplScale')) {
    $('tplScale').addEventListener('input', e => {
      const pct = Math.max(50, Math.min(200, +e.target.value));
      const val = clampElementScale(pct / 100);
      if (selectedTemplateElementId && templateElementsState[selectedTemplateElementId]) {
        templateElementsState[selectedTemplateElementId].scale = val;
      }
      if ($('tplScaleVal')) $('tplScaleVal').textContent = Math.round(val * 100);
      draw(performance.now() / 1000);
      notifyChange();
    });
  }

  if ($('tplAlign')) {
    $('tplAlign').addEventListener('change', e => {
      if (selectedTemplateElementId && templateElementsState[selectedTemplateElementId]) {
        templateElementsState[selectedTemplateElementId].align = e.target.value;
      }
      draw(performance.now() / 1000);
      notifyChange();
    });
  }

  if ($('tplElemVisible')) {
    $('tplElemVisible').addEventListener('change', e => {
      if (selectedTemplateElementId && templateElementsState[selectedTemplateElementId]) {
        templateElementsState[selectedTemplateElementId].visible = e.target.checked;
      }
      draw(performance.now() / 1000);
      notifyChange();
    });
  }

  if ($('tplAnchorRow')) {
    $('tplAnchorRow').addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const anchor = btn.dataset.anchor;
      const elem = selectedTemplateElementId ? templateElementsState[selectedTemplateElementId] : null;
      if (elem) {
        elem.anchor = anchor;
        if (anchor === 'auto') {
          elem.xOffset = 0; elem.yOffset = 0;
        } else if (anchor === 'top') {
          elem.yOffset = -140;
        } else if (anchor === 'center') {
          elem.yOffset = 0;
        } else if (anchor === 'bottom') {
          elem.yOffset = 140;
        }
        syncTemplateInspectorUI();
        draw(performance.now() / 1000);
        notifyChange();
      }
    });
  }

  if ($('btnResetTplElem')) {
    $('btnResetTplElem').addEventListener('click', () => {
      if (selectedTemplateElementId) {
        templateElementsState = resetTemplateElement(templateElementsState, selectedTemplateElementId);
        syncTemplateInspectorUI();
        draw(performance.now() / 1000);
        notifyChange();
      }
    });
  }

  if ($('btnResetAllTpl')) {
    $('btnResetAllTpl').addEventListener('click', () => {
      templateElementsState = resetAllTemplateElements();
      selectedTemplateElementIds = new Set(['brand']);
      selectedTemplateElementId = 'brand';
      syncTemplateInspectorUI();
      draw(performance.now() / 1000);
      notifyChange();
    });
  }

  const applyGroupNudge = (dx, dy) => {
    if (selectedTemplateElementIds.size === 0) return;
    templateElementsState = applyGroupDelta(templateElementsState, selectedTemplateElementIds, dx, dy);
    syncTemplateInspectorUI();
    draw(performance.now() / 1000);
    notifyChange();
  };

  if ($('btnGroupNudgeUp')) $('btnGroupNudgeUp').onclick = () => applyGroupNudge(0, -6);
  if ($('btnGroupNudgeDown')) $('btnGroupNudgeDown').onclick = () => applyGroupNudge(0, 6);
  if ($('btnGroupNudgeLeft')) $('btnGroupNudgeLeft').onclick = () => applyGroupNudge(-6, 0);
  if ($('btnGroupNudgeRight')) $('btnGroupNudgeRight').onclick = () => applyGroupNudge(6, 0);

  if ($('btnResetTplGroup')) {
    $('btnResetTplGroup').onclick = () => {
      templateElementsState = resetGroupElements(templateElementsState, selectedTemplateElementIds);
      syncTemplateInspectorUI();
      draw(performance.now() / 1000);
      notifyChange();
    };
  }

  if ($('btnDeselectAllTpl')) {
    $('btnDeselectAllTpl').onclick = () => {
      selectedTemplateElementIds = clearTemplateSelection();
      selectedTemplateElementId = null;
      syncTemplateInspectorUI();
      draw(performance.now() / 1000);
      notifyChange();
    };
  }

  if ($('tplInteractiveMode')) {
    $('tplInteractiveMode').addEventListener('change', () => {
      draw(performance.now() / 1000);
    });
  }
}
initTemplateElementsUI();

let mode='image',img=null;

function getTargetVideoClip(state) {
  const activeMtState = state || ((TL && TL.getState) ? TL.getState() : multitrackState);
  if (!activeMtState || !activeMtState.tracks) return null;
  // 1. If a clip is selected in the timeline, verify if it's a video clip
  if (activeMtState.selectedClipId) {
    const found = findClip(activeMtState, activeMtState.selectedClipId);
    if (found && (found.track?.type === 'video' || String(found.track?.id).startsWith('v'))) {
      return found;
    }
  }
  // 2. Active video clip at current timeline time
  const t = (typeof timelineTime === 'number') ? timelineTime : (vd.currentTime || 0);
  const { videoClips } = getActiveClipsAtTime(activeMtState, t);
  if (videoClips && videoClips.length > 0) {
    const v1 = videoClips.find(c => c.trackId === 'v1');
    const chosen = v1 || videoClips[videoClips.length - 1];
    return { clip: chosen, track: activeMtState.tracks[chosen.trackId] };
  }
  // 3. Fallback: first clip on v1 or any video track
  const trackOrder = Array.isArray(activeMtState.trackOrder) ? activeMtState.trackOrder : Object.keys(activeMtState.tracks);
  for (const tid of trackOrder) {
    const trk = activeMtState.tracks[tid];
    if (trk && (trk.type === 'video' || tid.startsWith('v')) && trk.clips?.length > 0) {
      return { clip: trk.clips[0], track: trk };
    }
  }
  return null;
}

const curMedia=()=>{
  if(mode==='video'){
    const target = getTargetVideoClip();
    if (target?.clip?.videoElement && target.clip.videoElement.videoWidth) {
      return target.clip.videoElement;
    }
    if(vd.videoWidth) return vd;
    const activeMtState = (TL && TL.getState) ? TL.getState() : multitrackState;
    const v1Clip = activeMtState?.tracks?.v1?.clips?.[0];
    if(v1Clip?.videoElement && v1Clip.videoElement.videoWidth) return v1Clip.videoElement;
    return null;
  }
  return img;
};
function mdims(){
  const s=curMedia();
  if(!s) return null;
  if(s.videoWidth != null) return { w: s.videoWidth, h: s.videoHeight };
  return { w: s.width, h: s.height };
}
function base(){const d=mdims(),m=FM(),c=Math.max((W-2*m)/d.w,(H-2*m)/d.h);return{w:d.w*c,h:d.h*c}}
function off(){const d=mdims();if(!d)return null;const b=base();return{w:b.w*$('scx').value,h:b.h*$('scy').value,dx:+$('px').value,dy:+$('py').value}}
function auto(){if(!img)return;const t=document.createElement('canvas');t.width=t.height=48;const c=t.getContext('2d');c.drawImage(img,0,0,48,48);const d=c.getImageData(0,0,48,48).data;let X=0,Y=0,T=0;
 for(let i=0;i<d.length;i+=4){const[h,s,l]=rgb2hsl(d[i],d[i+1],d[i+2]),w=s*(1-Math.abs(2*l-1));X+=w*Math.cos(h*6.2832);Y+=w*Math.sin(h*6.2832);T+=w}
 if(T<1){setAccent('#7c6fff');return}let h=Math.atan2(Y,X)/6.2832;if(h<0)h+=1;setAccent(hsl2hex(h,.85,.62))}
$('au').onchange=e=>{if(e.target.checked)auto()};
$('im').onchange=e=>{const f=e.target.files&&e.target.files[0];if(!f)return;const reader=new FileReader();reader.onload=()=>{mediaDataUrl=reader.result;const i=new Image();i.onload=()=>{img=i;if($('au').checked)auto();FK.image='contain';fitMedia('contain');notifyChange()};i.src=mediaDataUrl};reader.readAsDataURL(f)};
// ---- fit / fill / stretch
const FK={image:null,video:null};let dimDirty=false;
const SL=['scx','scy','px','py'],TFS={};
const saveT=k=>{TFS[k]=SL.map(i=>$(i).value)},loadT=k=>{if(TFS[k])SL.forEach((i,n)=>{$(i).value=TFS[k][n]})};
function fitMedia(kind){const d=mdims();if(!d)return;const m=FM(),iw=W-2*m,ih=H-2*m,b=base();$('px').value=$('py').value=0;
 if(kind==='stretch'){$('scx').value=iw/b.w;$('scy').value=ih/b.h}
 else{const k=kind==='cover'?1:Math.min(iw/d.w,ih/d.h)/Math.max(iw/d.w,ih/d.h);$('scx').value=$('scy').value=k}}
const refit=()=>{if(FK[mode])fitMedia(FK[mode])};
const setFit=kind=>{if(!curMedia())return;FK[mode]=kind;dimDirty=false;fitMedia(kind);notifyChange();};
$('fitC').onclick=()=>setFit('contain');$('fitF').onclick=()=>setFit('cover');$('fitS').onclick=()=>setFit('stretch');
['scx','scy','px','py'].forEach(k=>$(k).addEventListener('input',()=>{FK[mode]=null;dimDirty=false;notifyChange();}));
$('bw').addEventListener('input',()=>{refit();notifyChange()});
// numeric size
const dimSync=()=>{if(dimDirty||!curMedia())return;const r=rectNow();if(!r)return;$('rw').value=Math.round(r.w);$('rh').value=Math.round(r.h)};
['rw','rh'].forEach(k=>$(k).addEventListener('input',()=>{dimDirty=true;if($('rl').checked){const r=rectNow();if(r){if(k==='rw')$('rh').value=Math.round($('rw').value*r.h/r.w);else $('rw').value=Math.round($('rh').value*r.w/r.h)}}}));
function applyDims(){
  const w=Math.max(10,+$('rw').value||0),h=Math.max(10,+$('rh').value||0);
  if(mode==='video'){
    const target=getTargetVideoClip();
    if(target?.clip){
      const curR=rectNow();
      if(curR&&curR.w>0&&curR.h>0){
        const scFactorX=w/curR.w;
        const scFactorY=h/curR.h;
        const curScaleX=target.clip.transform?.scaleX??target.clip.transform?.scale??1.0;
        const curScaleY=target.clip.transform?.scaleY??target.clip.transform?.scale??1.0;
        const newScaleX=Number((curScaleX*scFactorX).toFixed(3));
        const newScaleY=Number((curScaleY*scFactorY).toFixed(3));
        target.clip.transform={
          ...(target.clip.transform||{}),
          scaleX:newScaleX,
          scaleY:newScaleY,
          scale:Number(((newScaleX+newScaleY)/2).toFixed(3))
        };
        if(TL&&TL.syncClipInspector)TL.syncClipInspector();
        if(TL&&TL.onMultitrackChange)TL.onMultitrackChange(multitrackState);
      }
    }
  }
  const b=curMedia()&&base();
  if(b){$('scx').value=w/b.w;$('scy').value=h/b.h;}
  FK[mode]=null;dimDirty=false;notifyChange();
}
$('rz').onclick=applyDims;['rw','rh'].forEach(k=>$(k).addEventListener('keydown',e=>{if(e.key==='Enter')applyDims()}));
const bgc=document.createElement('canvas'),bgx=bgc.getContext('2d');bgc.width=40;

function hitTestVideoClip(px, py) {
  if (mode !== 'video') return null;
  const activeMtState = (TL && TL.getState) ? TL.getState() : multitrackState;
  if (!activeMtState || !activeMtState.tracks) return null;
  const t = (typeof timelineTime === 'number') ? timelineTime : (vd.currentTime || 0);
  const { videoClips } = getActiveClipsAtTime(activeMtState, t);
  if (!videoClips || videoClips.length === 0) return null;

  const sorted = sortVideoClipsByLayer(videoClips, activeMtState.trackOrder).reverse();
  const o = off();
  const m = FM(), iw = W - 2 * m, ih = H - 2 * m;
  const baseBounds = o ? {
    x: Math.round(m + (iw - o.w) / 2 + o.dx),
    y: Math.round(m + (ih - o.h) / 2 + o.dy),
    width: Math.round(o.w),
    height: Math.round(o.h)
  } : null;

  for (const clip of sorted) {
    const trk = activeMtState.tracks[clip.trackId];
    if (trk && trk.visible === false) continue;
    const vidEl = clip.videoElement || (clip.trackId === 'v1' && vd.videoWidth ? vd : null);
    const vidW = vidEl?.videoWidth || 1920;
    const vidH = vidEl?.videoHeight || 1080;
    const p = computeClipPlacement(clip, W, H, vidW, vidH, { baseBounds });
    if (p && p.width > 0 && p.height > 0) {
      if (px >= p.x && px <= p.x + p.width && py >= p.y && py <= p.y + p.height) {
        return { clip, track: trk, placement: p };
      }
    }
  }
  return null;
}

// on-canvas free transform
function rectNow(){
  if(mode==='video'){
    const target=getTargetVideoClip();
    if(target&&target.clip){
      const vidEl=target.clip.videoElement||(target.clip.trackId==='v1'&&vd.videoWidth?vd:null);
      const vidW=vidEl?.videoWidth||1920;
      const vidH=vidEl?.videoHeight||1080;
      const o=off();
      const m=FM(),iw=W-2*m,ih=H-2*m;
      const baseBounds=o?{x:Math.round(m+(iw-o.w)/2+o.dx),y:Math.round(m+(ih-o.h)/2+o.dy),width:Math.round(o.w),height:Math.round(o.h)}:null;
      const p=computeClipPlacement(target.clip,W,H,vidW,vidH,{baseBounds});
      if(p&&p.width>0&&p.height>0){
        return {x:p.x,y:p.y,w:p.width,h:p.height,rotation:p.rotation||0,clipId:target.clip.id,trackId:target.clip.trackId};
      }
    }
  }
  const o=off(),m=FM();
  return o?{x:m+(W-2*m-o.w)/2+o.dx,y:m+(H-2*m-o.h)/2+o.dy,w:o.w,h:o.h}:null;
}
function hit(px,py){const r=rectNow();if(!r)return null;const R=28,pt={tl:[r.x,r.y],tr:[r.x+r.w,r.y],bl:[r.x,r.y+r.h],br:[r.x+r.w,r.y+r.h],t:[r.x+r.w/2,r.y],b:[r.x+r.w/2,r.y+r.h],l:[r.x,r.y+r.h/2],r:[r.x+r.w,r.y+r.h/2]};
 for(const k in pt)if(Math.abs(px-pt[k][0])<R&&Math.abs(py-pt[k][1])<R)return k;return px>r.x&&px<r.x+r.w&&py>r.y&&py<r.y+r.h?'mv':null}
const CUR={tl:'nwse-resize',br:'nwse-resize',tr:'nesw-resize',bl:'nesw-resize',t:'ns-resize',b:'ns-resize',l:'ew-resize',r:'ew-resize',mv:'move'};
const cpos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height]};
let tf=null;
cv.addEventListener('pointerdown',e=>{
  const [px,py]=cpos(e);
  const isTplInteractive = $('tplInteractiveMode') ? $('tplInteractiveMode').checked : true;
  if (isTplInteractive) {
    const hitTpl = hitTestTemplateElement(px, py, currentTemplateBoxes);
    if (hitTpl) {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch {}
      const isModifier = e.ctrlKey || e.metaKey || e.shiftKey;
      if (isModifier) {
        selectedTemplateElementIds = toggleElementSelection(selectedTemplateElementIds, hitTpl.id);
      } else {
        if (!selectedTemplateElementIds.has(hitTpl.id)) {
          selectedTemplateElementIds = new Set([hitTpl.id]);
        }
      }
      selectedTemplateElementId = selectedTemplateElementIds.size > 0 ? Array.from(selectedTemplateElementIds)[0] : null;
      syncTemplateInspectorUI();

      const origPositions = new Map();
      selectedTemplateElementIds.forEach(id => {
        const el = templateElementsState[id] || DEFAULT_TEMPLATE_ELEMENT;
        origPositions.set(id, { origX: el.xOffset || 0, origY: el.yOffset || 0 });
      });

      templateDragState = {
        startX: px,
        startY: py,
        origPositions
      };
      draw(performance.now() / 1000);
      return;
    } else {
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && selectedTemplateElementIds.size > 0) {
        const mediaHit = ($('tf').checked && curMedia()) ? hit(px, py) : null;
        if (!mediaHit) {
          selectedTemplateElementIds = clearTemplateSelection();
          selectedTemplateElementId = null;
          syncTemplateInspectorUI();
          draw(performance.now() / 1000);
        }
      }
    }
  }

  if (mode === 'video') {
    const handleHit = ($('tf').checked && curMedia()) ? hit(px, py) : null;
    if (handleHit && handleHit !== 'mv') {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch {}
      const target = getTargetVideoClip();
      const clip = target?.clip;
      tf = {
        k: handleHit,
        px,
        py,
        r: rectNow(),
        clip,
        origTf: clip ? { ...(clip.transform || {}) } : null,
        origScale: clip?.transform?.scale ?? 1.0,
        origScaleX: clip?.transform?.scaleX ?? clip?.transform?.scale ?? 1.0,
        origScaleY: clip?.transform?.scaleY ?? clip?.transform?.scale ?? 1.0,
        origX: clip?.transform?.x ?? 0,
        origY: clip?.transform?.y ?? 0
      };
      return;
    }

    const clickedLayer = hitTestVideoClip(px, py);
    if (clickedLayer) {
      const activeMtState = (TL && TL.getState) ? TL.getState() : multitrackState;
      if (activeMtState.selectedClipId !== clickedLayer.clip.id) {
        if (TL && TL.selectClip) {
          TL.selectClip(clickedLayer.clip.id);
        }
      }
      if ($('tf').checked) {
        e.preventDefault();
        try { cv.setPointerCapture(e.pointerId); } catch {}
        const clip = clickedLayer.clip;
        tf = {
          k: 'mv',
          px,
          py,
          r: rectNow(),
          clip,
          origTf: clip ? { ...(clip.transform || {}) } : null,
          origScale: clip?.transform?.scale ?? 1.0,
          origScaleX: clip?.transform?.scaleX ?? clip?.transform?.scale ?? 1.0,
          origScaleY: clip?.transform?.scaleY ?? clip?.transform?.scale ?? 1.0,
          origX: clip?.transform?.x ?? 0,
          origY: clip?.transform?.y ?? 0
        };
        draw(performance.now() / 1000);
        return;
      }
    }
  }

  if (!$('tf').checked || !curMedia()) return;
  const k = hit(px, py);
  if (!k) return;
  e.preventDefault();
  try { cv.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  const target = getTargetVideoClip();
  const clip = target?.clip;
  tf = {
    k,
    px,
    py,
    r: rectNow(),
    clip,
    origTf: clip ? { ...(clip.transform || {}) } : null,
    origScale: clip?.transform?.scale ?? 1.0,
    origScaleX: clip?.transform?.scaleX ?? clip?.transform?.scale ?? 1.0,
    origScaleY: clip?.transform?.scaleY ?? clip?.transform?.scale ?? 1.0,
    origX: clip?.transform?.x ?? 0,
    origY: clip?.transform?.y ?? 0
  };
});

cv.addEventListener('pointermove',e=>{
  const [px,py]=cpos(e);

  if (templateDragState && templateDragState.origPositions) {
    const dx = px - templateDragState.startX;
    const dy = py - templateDragState.startY;

    templateDragState.origPositions.forEach((orig, id) => {
      const elem = templateElementsState[id];
      if (elem) {
        elem.xOffset = clampElementOffset(orig.origX + dx);
        elem.yOffset = clampElementOffset(orig.origY + dy);
      }
    });

    if (selectedTemplateElementIds.size === 1 && selectedTemplateElementId) {
      const singleElem = templateElementsState[selectedTemplateElementId];
      if (singleElem) {
        if ($('tplX')) $('tplX').value = singleElem.xOffset;
        if ($('tplXVal')) $('tplXVal').textContent = singleElem.xOffset;
        if ($('tplY')) $('tplY').value = singleElem.yOffset;
        if ($('tplYVal')) $('tplYVal').textContent = singleElem.yOffset;
      }
    }

    draw(performance.now() / 1000);
    notifyChange();
    return;
  }

  const isTplInteractive = $('tplInteractiveMode') ? $('tplInteractiveMode').checked : true;
  if (isTplInteractive && !tf) {
    const hoverHit = hitTestTemplateElement(px, py, currentTemplateBoxes);
    if (hoverHit) {
      cv.style.cursor = 'move';
      return;
    }
  }

  if (!tf) {
    cv.style.cursor = $('tf').checked && curMedia() ? (CUR[hit(px, py)] || 'default') : 'default';
    return;
  }
  FK[mode] = null;
  dimDirty = false;
  const { k, r, clip, origTf, origScale, origScaleX, origScaleY, origX, origY } = tf;
  const dx = px - tf.px, dy = py - tf.py, al = e.altKey;
  let x1 = r.x, y1 = r.y, x2 = r.x + r.w, y2 = r.y + r.h;

  if (k === 'mv') {
    x1 += dx; x2 += dx; y1 += dy; y2 += dy;
    if (clip && mode === 'video') {
      const newX = Math.round((origX || 0) + dx);
      const newY = Math.round((origY || 0) + dy);
      clip.transform = { ...(origTf || {}), x: newX, y: newY };
      if (clip.trackId === 'v1') {
        $('px').value = Math.round((x1 + x2) / 2 - W / 2);
        $('py').value = Math.round((y1 + y2) / 2 - H / 2);
      }
      dimSync();
      if (TL && TL.syncClipInspector) TL.syncClipInspector();
      draw(performance.now() / 1000);
      notifyChange();
      return;
    }
  } else {
    if (k.includes('l')) { x1 += dx; if (al) x2 -= dx; }
    if (k.includes('r')) { x2 += dx; if (al) x1 -= dx; }
    if (k.includes('t')) { y1 += dy; if (al) y2 -= dy; }
    if (k.includes('b')) { y2 += dy; if (al) y1 -= dy; }

    const isProportional = ($('lk')?.checked !== e.shiftKey) && (clip?.transform?.lockAspect !== false);
    if (k.length === 2 && isProportional) {
      const sc = Math.max((x2 - x1) / r.w, (y2 - y1) / r.h, 0.05);
      const nw = r.w * sc, nh = r.h * sc;
      if (al) {
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        x1 = cx - nw / 2; x2 = cx + nw / 2;
        y1 = cy - nh / 2; y2 = cy + nh / 2;
      } else {
        if (k.includes('l')) { x1 = r.x + r.w - nw; x2 = r.x + r.w; }
        else { x1 = r.x; x2 = r.x + nw; }
        if (k.includes('t')) { y1 = r.y + r.h - nh; y2 = r.y + r.h; }
        else { y1 = r.y; y2 = r.y + nh; }
      }
    }

    if (clip && mode === 'video') {
      let newScaleX = origScaleX ?? origScale ?? 1.0;
      let newScaleY = origScaleY ?? origScale ?? 1.0;
      let centerShiftX = 0;
      let centerShiftY = 0;

      const origCenterX = r.x + r.w / 2;
      const origCenterY = r.y + r.h / 2;
      const newCenterX = (x1 + x2) / 2;
      const newCenterY = (y1 + y2) / 2;

      if (k === 'l' || k === 'r') {
        // Horizontal stretch only (width change)
        const scaleFactorX = Math.max(0.05, (x2 - x1) / r.w);
        newScaleX = Number(((origScaleX ?? origScale ?? 1.0) * scaleFactorX).toFixed(3));
        centerShiftX = Math.round(newCenterX - origCenterX);
      } else if (k === 't' || k === 'b') {
        // Vertical stretch only (height change)
        const scaleFactorY = Math.max(0.05, (y2 - y1) / r.h);
        newScaleY = Number(((origScaleY ?? origScale ?? 1.0) * scaleFactorY).toFixed(3));
        centerShiftY = Math.round(newCenterY - origCenterY);
      } else if (k.length === 2) {
        // Corner handles
        if (isProportional) {
          const sc = Math.max(0.05, (x2 - x1) / r.w);
          newScaleX = Number(((origScaleX ?? origScale ?? 1.0) * sc).toFixed(3));
          newScaleY = Number(((origScaleY ?? origScale ?? 1.0) * sc).toFixed(3));
        } else {
          const scX = Math.max(0.05, (x2 - x1) / r.w);
          const scY = Math.max(0.05, (y2 - y1) / r.h);
          newScaleX = Number(((origScaleX ?? origScale ?? 1.0) * scX).toFixed(3));
          newScaleY = Number(((origScaleY ?? origScale ?? 1.0) * scY).toFixed(3));
        }
        centerShiftX = Math.round(newCenterX - origCenterX);
        centerShiftY = Math.round(newCenterY - origCenterY);
      }

      clip.transform = {
        ...(origTf || {}),
        scale: Number(((newScaleX + newScaleY) / 2).toFixed(3)),
        scaleX: newScaleX,
        scaleY: newScaleY,
        x: Math.round((origX || 0) + centerShiftX),
        y: Math.round((origY || 0) + centerShiftY)
      };

      if (clip.trackId === 'v1') {
        const b = base();
        if (b) {
          if (k.includes('l') || k.includes('r') || k.length === 2) {
            $('scx').value = Math.max(40, x2 - x1) / b.w;
          }
          if (k.includes('t') || k.includes('b') || k.length === 2) {
            $('scy').value = Math.max(40, y2 - y1) / b.h;
          }
        }
      }
      dimSync();
      if (TL && TL.syncClipInspector) TL.syncClipInspector();
      draw(performance.now() / 1000);
      notifyChange();
      return;
    }
  }

  const b = base();
  if (b) {
    if (k.includes('l') || k.includes('r') || k.length === 2) {
      $('scx').value = Math.max(40, x2 - x1) / b.w;
    }
    if (k.includes('t') || k.includes('b') || k.length === 2) {
      $('scy').value = Math.max(40, y2 - y1) / b.h;
    }
  }
  if (k.includes('l') || k.includes('r') || k === 'mv' || k.length === 2) {
    $('px').value = Math.round((x1 + x2) / 2 - W / 2);
  }
  if (k.includes('t') || k.includes('b') || k === 'mv' || k.length === 2) {
    $('py').value = Math.round((y1 + y2) / 2 - H / 2);
  }
  dimSync();
  draw(performance.now() / 1000);
  notifyChange();
});

cv.addEventListener('pointerup', () => {
  if (templateDragState) {
    templateDragState = null;
    notifyChange();
  }
  if (tf) {
    if (tf.clip && mode === 'video' && TL && TL.onMultitrackChange) {
      TL.onMultitrackChange(multitrackState);
    }
    tf = null;
  }
});

cv.addEventListener('pointercancel', () => {
  templateDragState = null;
  tf = null;
});

window.addEventListener('keydown', e => {
  const activeEl = document.activeElement;
  if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) return;
  const isTplInteractive = $('tplInteractiveMode') ? $('tplInteractiveMode').checked : true;
  if (!isTplInteractive) return;

  if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) {
    e.preventDefault();
    selectedTemplateElementIds = selectAllTemplateElements();
    selectedTemplateElementId = Array.from(selectedTemplateElementIds)[0];
    syncTemplateInspectorUI();
    draw(performance.now() / 1000);
    notifyChange();
    return;
  }

  if (selectedTemplateElementIds.size === 0) return;

  const step = e.shiftKey ? 10 : 2;
  let handled = false;

  if (e.key === 'ArrowLeft') {
    templateElementsState = applyGroupDelta(templateElementsState, selectedTemplateElementIds, -step, 0);
    handled = true;
  } else if (e.key === 'ArrowRight') {
    templateElementsState = applyGroupDelta(templateElementsState, selectedTemplateElementIds, step, 0);
    handled = true;
  } else if (e.key === 'ArrowUp') {
    templateElementsState = applyGroupDelta(templateElementsState, selectedTemplateElementIds, 0, -step);
    handled = true;
  } else if (e.key === 'ArrowDown') {
    templateElementsState = applyGroupDelta(templateElementsState, selectedTemplateElementIds, 0, step);
    handled = true;
  } else if (e.key === 'Escape') {
    selectedTemplateElementIds = clearTemplateSelection();
    selectedTemplateElementId = null;
    handled = true;
  }

  if (handled) {
    e.preventDefault();
    syncTemplateInspectorUI();
    draw(performance.now() / 1000);
    notifyChange();
  }
});

// modes
function setMode(m){
  saveT(mode);
  mode=m;
  loadT(m);
  document.body.dataset.mode=m;
  if($('tImg')) $('tImg').classList.toggle('on',m==='image');
  if($('tVid')) $('tVid').classList.toggle('on',m==='video');
  if($('tEdit')) $('tEdit').classList.toggle('on',m==='edit');
  if(m!=='video') vd.pause();
  else if(TL) requestAnimationFrame(()=>TL.fit());
  if(m==='edit'&&ED) ED.inval();
  refit();
}
if($('tImg')) $('tImg').onclick=()=>setMode('image');
if($('tVid')) $('tVid').onclick=()=>setMode('video');
if($('tEdit')) $('tEdit').onclick=()=>setMode('edit');
setMode('image');
function onMultitrackChangeHandler(newState) {
  multitrackState = newState;
  attachAllMultitrackAudioSources();
  dimSync();
  notifyChange();
}
TL=initTimeline({
  $,
  vd,
  segs,
  getSel:()=>selSeg,
  onSelect:setSel,
  onEdit:(full)=>rs(full),
  split:splitAt,
  remove:removeSel,
  play:()=>togglePlay(),
  multitrackState,
  onMultitrackChange:onMultitrackChangeHandler,
  onSeek:(t)=>seekTimeline(t)
});
TL.render();

// exports & clipboard
async function exportImage(){
  const m=$('msg');m.textContent='جاري التصدير…';if(!img){m.textContent='ارفع صورة أولاً.';return}
  try{
    EX=1;
    const mult=+($('exRes')&&$('exRes').value)||1;
    const mime=($('exFmt')&&$('exFmt').value)||'image/png';
    const ext=mime.includes('webp')?'webp':'png';
    let b;
    if(mult===2){
      cv.width=W*2;cv.height=H*2;
      x.save();x.scale(2,2);draw(1e6);x.restore();
      b=await new Promise((r,j)=>cv.toBlob(v=>v?r(v):j(new Error('toBlob returned null')),mime,0.95));
      cv.width=W;cv.height=H;
    }else{
      draw(1e6);
      b=await new Promise((r,j)=>cv.toBlob(v=>v?r(v):j(new Error('toBlob returned null')),mime,0.95));
    }
    await saveBlob(b,'hood-media-post.'+ext);
    m.textContent='تم حفظ الصورة بنجاح ('+(mult===2?'2x فائقة الوضوح':'1x')+').';
  }catch(e){
    m.textContent='تعذّر التصدير: '+((e&&e.message)||e);
  }finally{
    EX=0;
  }
}

async function copyImageToClipboard(){
  const m=$('msg');
  if(!img&&mode==='image'){m.textContent='ارفع صورة أولاً لتتمكن من نسخها.';return}
  m.textContent='جاري تحضير ونسخ الصورة للحافظة…';
  try{
    EX=1;draw(1e6);
    const b=await new Promise((r,j)=>cv.toBlob(v=>v?r(v):j(new Error('toBlob returned null')),'image/png'));
    if(!navigator.clipboard||!navigator.clipboard.write){
      throw new Error('متصفحك لا يدعم نسخ الصور مباشرة، استخدم التصدير.');
    }
    await navigator.clipboard.write([new ClipboardItem({'image/png':b})]);
    m.textContent='تم نسخ الصورة إلى الحافظة بنجاح! 📋 يمكنك لصقها مباشرة.';
  }catch(e){
    m.textContent='تعذّر النسخ: '+((e&&e.message)||e);
  }finally{
    EX=0;
  }
}
if($('btnCopy'))$('btnCopy').onclick=copyImageToClipboard;

function draw(t){
 const now=performance.now()/1000,m=FM(),CH=Math.min(70,24+m),iw=W-2*m,ih=H-2*m,tin=+$('ti').value||0,tt=tout(),prog=mode==='video'&&tt>tin?clamp((t-tin)/(tt-tin)):0;
 const isRtl = langSpec.dir === 'rtl';
 const coords = getLayoutCoordinates(curLang, {
   W, H, margin: m, topOffset: TO, bottomOffset: BO, progress: prog
 });

  if (isPreviewingOutro) return;

  const activeMtState = (TL && TL.getState) ? TL.getState() : multitrackState;
  const maxDur = activeMtState?.duration || vd.duration || 10;
  const baseTo = Math.min(tout() || maxDur, maxDur);
  const hasOutro = Boolean(outroState.enabled && (outroState.image || outroState.imageDataUrl));
  const outroDur = hasOutro ? clampOutroDuration(outroState.duration) : 0;

  const isTplOverlayExport = Boolean(templateOverlayExportConfig && templateOverlayExportConfig.active);

  if (hasOutro && outroState.image && t > baseTo && !isTplOverlayExport) {
    const outroProg = getOutroProgressAtTime(t, baseTo, outroDur);
    x.clearRect(0, 0, W, H);
    x.save();
    poly(m, m, iw, ih, CH);
    x.clip();
    renderOutroFrame(x, W, H, outroState.image, outroProg, outroState.effect, {
      transition: outroState.transition,
      transitionDuration: outroState.transitionDuration,
      duration: outroDur,
      bgStyle: outroState.bgStyle,
      accentColor: P
    });
    x.restore();

    x.save();
    x.strokeStyle = hexA(P, 0.4);
    x.lineWidth = 3;
    poly(m, m, iw, ih, CH);
    x.stroke();
    x.restore();
    return;
  }
  const chromaFill = isTplOverlayExport ? templateOverlayExportConfig.fillStyle : null;
  const isAlphaExport = isTplOverlayExport && templateOverlayExportConfig.mode === 'alpha';

  x.clearRect(0,0,W,H);x.direction=coords.canvasDirection;x.textAlign='center';x.textBaseline='middle';
  if (isAlphaExport) {
    // Canvas left transparent
  } else if (isTplOverlayExport && chromaFill) {
    x.fillStyle = chromaFill;
    x.fillRect(0,0,W,H);
  } else {
    x.fillStyle=BG;x.fillRect(0,0,W,H);
    x.strokeStyle=hexA(P,.09);x.lineWidth=1;for(let i=0;i<=W;i+=54){x.beginPath();x.moveTo(i,0);x.lineTo(i,H);x.stroke()}for(let i=0;i<=H;i+=54){x.beginPath();x.moveTo(0,i);x.lineTo(W,i);x.stroke()}
  }

  x.save();poly(m,m,iw,ih,CH);x.clip();
  let hasDrawnVideo = false;

  if (isTplOverlayExport) {
    hasDrawnVideo = true;
    if (isAlphaExport) {
      x.clearRect(m, m, iw, ih);
    } else {
      x.fillStyle = chromaFill;
      x.fillRect(m, m, iw, ih);
    }
  } else {
    const src=curMedia();
    const activeMtState = (TL && TL.getState) ? TL.getState() : multitrackState;
  if (mode === 'video' && activeMtState) {
    const { videoClips } = getActiveClipsAtTime(activeMtState, t);
    videoClips.forEach(c => {
      if (c.trackId === 'v1' && !c.videoElement && vd.videoWidth) {
        c.videoElement = vd;
      }
    });
    const renderableClips = videoClips.filter(c => {
      const trk = activeMtState.tracks[c.trackId];
      if (trk && trk.visible === false) return false;
      return c.videoElement && c.videoElement.videoWidth;
    });

    if (renderableClips.length > 0) {
      hasDrawnVideo = true;
      const vfStr = getVideoFilterString({
        bright: +($('vBright') && $('vBright').value) || 100,
        contrast: +($('vContrast') && $('vContrast').value) || 100,
        sat: +($('vSat') && $('vSat').value) || 100
      });
      if (vfStr !== 'none') x.filter = vfStr;

      const o = off();
      const baseBounds = o ? {
        x: Math.round(m + (iw - o.w) / 2 + o.dx),
        y: Math.round(m + (ih - o.h) / 2 + o.dy),
        width: Math.round(o.w),
        height: Math.round(o.h)
      } : null;

      if ($('bl').checked) {
        const baseVid = renderableClips.find(c => c.trackId === 'v1')?.videoElement || renderableClips[0]?.videoElement || null;
        if (baseVid && baseVid.videoWidth) {
          const d = { w: baseVid.videoWidth, h: baseVid.videoHeight };
          const cv2 = Math.max(iw / d.w, ih / d.h), k = 40 / iw, bh = Math.round(ih * k);
          if (bgc.height !== bh) bgc.height = bh;
          bgx.drawImage(baseVid, (iw - d.w * cv2) / 2 * k, (ih - d.h * cv2) / 2 * k, d.w * cv2 * k, d.h * cv2 * k);
          x.drawImage(bgc, m, m, iw, ih);
          x.fillStyle = 'rgba(7,7,15,.5)';
          x.fillRect(m, m, iw, ih);
        }
      }

      compositeVideoLayers(x, W, H, renderableClips, { offscreenCanvas: bgc, baseBounds, trackOrder: activeMtState.trackOrder }, activeMtState.trackOrder);
      x.filter = 'none';

      const vig = +($('vVignette') && $('vVignette').value) || 0;
      if (vig > 0) drawVignette(x, m, m, iw, ih, vig);
    }
  }

  if (!hasDrawnVideo) {
    if (mode === 'image' && img) {
      const o = off();
      if ($('bl').checked) {
        const d = mdims(), cv2 = Math.max(iw / d.w, ih / d.h), k = 40 / iw, bh = Math.round(ih * k);
        if (bgc.height !== bh) bgc.height = bh;
        bgx.drawImage(img, (iw - d.w * cv2) / 2 * k, (ih - d.h * cv2) / 2 * k, d.w * cv2 * k, d.h * cv2 * k);
        x.drawImage(bgc, m, m, iw, ih);
        x.fillStyle = 'rgba(7,7,15,.5)';
        x.fillRect(m, m, iw, ih);
      }
      x.drawImage(img, m + (iw - o.w) / 2 + o.dx, m + (ih - o.h) / 2 + o.dy, o.w, o.h);
    } else {
      // Pure Sequence Stage Background (Zero Phantom VD Fallback!)
      const g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, mix(P, '#000000', .55));
      g.addColorStop(1, mix(P, '#000000', .9));
      x.fillStyle = g;
      x.fillRect(m, m, iw, ih);

      const totalVideoClips = activeMtState ? Object.values(activeMtState.tracks)
        .filter(trk => trk.type === 'video' || String(trk.id).startsWith('v'))
        .reduce((acc, trk) => acc + (trk.clips?.length || 0), 0) : 0;

      if (totalVideoClips === 0 && !vd.src) {
        const rawLineCount = (segs[0] && segs[0].d ? segs[0].d.split('\n').filter(s => s.trim()).length : 0);
        const phY = rawLineCount >= 4 ? H * 0.22 : H * 0.38;
        const phAlpha = rawLineCount >= 4 ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.5)';
        const phFs = rawLineCount >= 4 ? 36 : 44;
        x.fillStyle = phAlpha;
        x.font = '700 ' + phFs + 'px ' + F;
        x.fillText(mode === 'video' ? (isRtl ? 'ارفع فيديو الخبر' : 'Upload Video') : (isRtl ? 'ارفع صورة الخبر' : 'Upload Image'), W / 2, phY);
      }
    }
  }
  }
  const goFactor = Math.max(0, Math.min(1, (typeof ST.go === 'number' ? ST.go : 0.8)));
  const pMix1 = 1 - (0.18 * goFactor);
  const pMix2 = 1 - (0.24 * goFactor);
  const gAlpha1 = Math.min(0.95, 0.45 + 0.35 * goFactor);
  const gAlpha2 = Math.min(0.98, 0.58 + 0.32 * goFactor);

  const shouldDrawVignette = !isTplOverlayExport || templateOverlayExportConfig.includeGradient;
  if (shouldDrawVignette) {
    const g2 = x.createLinearGradient(0, H * 0.4, 0, H);
    g2.addColorStop(0, 'rgba(7,7,15,0)');
    g2.addColorStop(0.75, hexA(mix(P, '#07070f', pMix1), gAlpha1));
    g2.addColorStop(1, hexA(mix(P, '#07070f', pMix2), gAlpha2));
    x.fillStyle = g2;
    x.fillRect(m, H * 0.4, iw, H * 0.6);
  }
  x.restore();

  x.save();
  x.strokeStyle = goFactor > 0 ? hexA(P, Math.max(0.18, goFactor)) : hexA('#ffffff', 0.15);
  x.lineWidth = 3;
  x.shadowColor = goFactor > 0.05 ? hexA(P, Math.min(1, goFactor * 1.1)) : 'transparent';
  x.shadowBlur = Math.round((20 + 8 * Math.sin(now * 3)) * goFactor);
  poly(m, m, iw, ih, CH);
  x.stroke();
  x.restore();

 // Brand Box: Right in RTL, Left in LTR
 const nm=($('nm').value.trim()||'HOOD INSIDERZ').split(/\s+/),l1=nm[0],l2=nm.slice(1).join(' ').split('').join(' ');
 x.direction='ltr';x.textAlign='left';x.font='900 54px '+F;const w1=x.measureText(l1).width;x.font='900 26px '+F;const w2=l2?x.measureText(l2).width:0;
 const mk=84,pad=22,gp=16,lw=pad+mk+gp+Math.max(w1,w2)+pad,lgh=116;
 const brandLayout = getLayoutCoordinates(curLang, { W, H, margin: m, topOffset: TO, brandWidth: lw, brandHeight: lgh });
 const lx = brandLayout.brandBox.x, ly = brandLayout.brandBox.y, cy = brandLayout.brandBox.cy;
 const tplBrand = templateElementsState.brand || DEFAULT_TEMPLATE_ELEMENT;
 const boxBrand = computeElementBoundingBox('brand', { x: lx, y: ly, width: lw, height: lgh }, tplBrand);
 currentTemplateBoxes.brand = boxBrand;
 if (tplBrand.visible !== false) {
   x.save();
   const bScale = tplBrand.scale || 1.0;
   if (tplBrand.align === 'center') {
     const origCx = lx + lw / 2;
     const origCy = ly + lgh / 2;
     x.translate(origCx + (tplBrand.xOffset || 0), origCy + (tplBrand.yOffset || 0));
     x.scale(bScale, bScale);
     x.translate(-origCx, -origCy);
   } else {
     x.translate(lx + (tplBrand.xOffset || 0), ly + (tplBrand.yOffset || 0));
     x.scale(bScale, bScale);
     x.translate(-lx, -ly);
   }
   x.fillStyle='rgba(7,7,15,.9)';poly(lx,ly,lw,lgh,26);x.fill();x.strokeStyle=P;x.lineWidth=2;x.stroke();
   if(logo){const s=Math.min(mk/logo.width,mk/logo.height),w=logo.width*s,h=logo.height*s;x.drawImage(logo,lx+pad+(mk-w)/2,cy-h/2,w,h)}else icon(lx+pad+mk/2,cy+2);
   const tx=lx+pad+mk+gp;x.fillStyle='#fff';x.font='900 54px '+F;x.fillText(l1,tx,l2?cy-17:cy+2);
   if(l2){x.fillStyle=P2;x.font='900 26px '+F;x.fillText(l2,tx,cy+28)}
   x.restore();
 }

 // Tag Pill: Top-left in RTL, Top-right in LTR
 const tg=$('tg').value.trim();
 if(tg){
   x.font='900 36px '+F;
   const w=x.measureText(tg).width+60;
   const tagLayout = getLayoutCoordinates(curLang, { W, H, margin: m, topOffset: TO, tagWidth: w });
   const tgx = tagLayout.tagPill.x, tgy = tagLayout.tagPill.y;
   const tplTag = templateElementsState.tag || DEFAULT_TEMPLATE_ELEMENT;
   const boxTag = computeElementBoundingBox('tag', { x: tgx, y: tgy, width: w, height: 64 }, tplTag);
   currentTemplateBoxes.tag = boxTag;
   if (tplTag.visible !== false) {
     x.save();
     const tagScale = tplTag.scale || 1.0;
     if (tplTag.align === 'center') {
       const origCx = tgx + w / 2;
       const origCy = tgy + 32;
       x.translate(origCx + (tplTag.xOffset || 0), origCy + (tplTag.yOffset || 0));
       x.scale(tagScale, tagScale);
       x.translate(-origCx, -origCy);
     } else {
       x.translate(tgx + (tplTag.xOffset || 0), tgy + (tplTag.yOffset || 0));
       x.scale(tagScale, tagScale);
       x.translate(-tgx, -tgy);
     }
     x.fillStyle=P;
     poly(tgx,tgy,w,64,18);
     x.fill();
     x.fillStyle=lum(P)>.6?'#07070f':'#fff';
     x.direction=langSpec.dir;
     x.textAlign='center';
     x.fillText(tg,tagLayout.tagPill.textX,tagLayout.tagPill.textY);
     x.restore();
   }
 } else {
   delete currentTemplateBoxes.tag;
 }

 // Source Pill: Below tag pill, aligned with the tag
 const sr=$('sr').value.trim();
 if(sr){
   const srcPrefix = langSpec.source || 'المصدر: ';
   const srcFull = srcPrefix + sr;
   x.direction=langSpec.dir;
   x.textAlign='center';
   x.font='700 28px '+F;
   const sw2=x.measureText(srcFull).width+44;
   const srcLayout = getLayoutCoordinates(curLang, { W, H, margin: m, topOffset: TO, sourceWidth: sw2 });
   const srx = srcLayout.sourceBadge.x, sry = srcLayout.sourceBadge.y;
   const tplSource = templateElementsState.source || DEFAULT_TEMPLATE_ELEMENT;
   const boxSource = computeElementBoundingBox('source', { x: srx, y: sry, width: sw2, height: 52 }, tplSource);
   currentTemplateBoxes.source = boxSource;
   if (tplSource.visible !== false) {
     x.save();
     const srcScale = tplSource.scale || 1.0;
     if (tplSource.align === 'center') {
       const origCx = srx + sw2 / 2;
       const origCy = sry + 26;
       x.translate(origCx + (tplSource.xOffset || 0), origCy + (tplSource.yOffset || 0));
       x.scale(srcScale, srcScale);
       x.translate(-origCx, -origCy);
     } else {
       x.translate(srx + (tplSource.xOffset || 0), sry + (tplSource.yOffset || 0));
       x.scale(srcScale, srcScale);
       x.translate(-srx, -sry);
     }
     x.fillStyle='rgba(7,7,15,.88)';
     poly(srx,sry,sw2,52,14);
     x.fill();
     x.strokeStyle=hexA(P,.8);
     x.lineWidth=2;
     x.stroke();
     x.fillStyle='rgba(255,255,255,.9)';
     x.fillText(srcFull,srcLayout.sourceBadge.textX,srcLayout.sourceBadge.textY);
     x.restore();
   }
 } else {
   delete currentTemplateBoxes.source;
 }

 // Footer handle & progress bar:
 const hd=$('hd').value.trim(),fy=coords.footer.y;
 const trackX = coords.footer.progressBar.track.x;
 const trackY = coords.footer.progressBar.track.y;
 const trackW = coords.footer.progressBar.track.width;
 const handleY = coords.footer.handle.y;
 const baseBoxFooter = {
   x: trackX,
   y: trackY - 10,
   width: trackW,
   height: Math.max(50, (handleY + 22) - (trackY - 10))
 };
 const tplFooter = templateElementsState.footer || DEFAULT_TEMPLATE_ELEMENT;
 const boxFooter = computeElementBoundingBox('footer', baseBoxFooter, tplFooter);
 currentTemplateBoxes.footer = boxFooter;
 if (tplFooter.visible !== false) {
   x.save();
   const ftScale = tplFooter.scale || 1.0;
   if (tplFooter.align === 'center') {
     const origCx = baseBoxFooter.x + baseBoxFooter.width / 2;
     const origCy = baseBoxFooter.y + baseBoxFooter.height / 2;
     x.translate(origCx + (tplFooter.xOffset || 0), origCy + (tplFooter.yOffset || 0));
     x.scale(ftScale, ftScale);
     x.translate(-origCx, -origCy);
   } else {
     x.translate(baseBoxFooter.x + (tplFooter.xOffset || 0), baseBoxFooter.y + (tplFooter.yOffset || 0));
     x.scale(ftScale, ftScale);
     x.translate(-baseBoxFooter.x, -baseBoxFooter.y);
   }
   x.fillStyle=hexA(P,.3);
   x.fillRect(coords.footer.progressBar.track.x,coords.footer.progressBar.track.y,coords.footer.progressBar.track.width,coords.footer.progressBar.track.height);
   x.fillStyle=P;
   x.fillRect(coords.footer.progressBar.active.x,coords.footer.progressBar.active.y,coords.footer.progressBar.active.width,coords.footer.progressBar.active.height);
   x.direction='ltr';
   x.textAlign=coords.footer.handle.textAlign;
   x.fillStyle='rgba(255,255,255,.8)';
   x.font='700 30px '+F;
   x.fillText(hd,coords.footer.handle.x,coords.footer.handle.y);
   x.restore();
 }

 // Platform Badges:
 const activePlatforms = ord.filter(k=>$('p_'+k).checked);
 if (activePlatforms.length > 0) {
   const platXs = activePlatforms.map((k, n) => coords.footer.platforms.getX(n));
   const minPlatX = Math.min(...platXs) - 44;
   const maxPlatX = Math.max(...platXs) + 44;
   const baseBoxPlat = {
     x: minPlatX,
     y: coords.footer.platforms.y - 44,
     width: maxPlatX - minPlatX,
     height: 88
   };
   const tplPlatforms = templateElementsState.platforms || DEFAULT_TEMPLATE_ELEMENT;
   const boxPlatforms = computeElementBoundingBox('platforms', baseBoxPlat, tplPlatforms);
   currentTemplateBoxes.platforms = boxPlatforms;
   if (tplPlatforms.visible !== false) {
     x.save();
     const plScale = tplPlatforms.scale || 1.0;
     if (tplPlatforms.align === 'center') {
       const origCx = baseBoxPlat.x + baseBoxPlat.width / 2;
       const origCy = baseBoxPlat.y + baseBoxPlat.height / 2;
       x.translate(origCx + (tplPlatforms.xOffset || 0), origCy + (tplPlatforms.yOffset || 0));
       x.scale(plScale, plScale);
       x.translate(-origCx, -origCy);
     } else {
       x.translate(baseBoxPlat.x + (tplPlatforms.xOffset || 0), baseBoxPlat.y + (tplPlatforms.yOffset || 0));
       x.scale(plScale, plScale);
       x.translate(-baseBoxPlat.x, -baseBoxPlat.y);
     }
     activePlatforms.forEach((k,n)=>plogo(k,coords.footer.platforms.getX(n),coords.footer.platforms.y,place[k].r));
     x.restore();
   }
 } else {
   delete currentTemplateBoxes.platforms;
 }

 // Detail cards & Headline Proportional Auto-Scaling & Vertical Safe Zone
 x.direction=coords.canvasDirection;
 x.textAlign='center';
 let seg = mode === 'video' ? getActiveCaptionAtTime(segs, t) : segs[0];
 if (!seg && mode === 'video' && Array.isArray(segs) && segs.length > 0) {
   seg = segs.filter(q => (Number(q.t) || 0) <= t).pop() || segs[0];
 }
 if (!seg) {
   delete currentTemplateBoxes.headline;
   delete currentTemplateBoxes.details;
 } else {
   const hasExplicitDur = typeof seg.duration === 'number' && seg.duration > 0;
   const segDur = hasExplicitDur ? Number(seg.duration) : 1e6;
   const remaining = hasExplicitDur ? ((Number(seg.t) + segDur) - t) : 10;
   const ox = (mode === 'video' && hasExplicitDur) ? (remaining < 0.28 ? ease(clamp(remaining / 0.28)) : 1) : 1;
   const yo = (mode === 'video' && hasExplicitDur) ? (-26 * (1 - ox)) : 0;

   // Calculate strict vertical safe zone to prevent text shooting off the top ("ما يطير المنشور")
   const headerBottom = Math.max(ly + lgh, m + 18 + TO + (sr ? 134 : (tg ? 74 : 0)));
   const safeZoneTop = headerBottom + 26;
   const safeZoneBottom = fy - 68;
   const availHeight = Math.max(260, safeZoneBottom - safeZoneTop);

   // Base parameters
   const baseHs = ST.hs || 82;
   const lhFactor = (langSpec && langSpec.lhFactor) || 1.3;
   const rawLines = (seg.d || '').split('\n').filter(s => s.trim());
   const testHl = hwrap(seg.h || '', baseHs, iw - 120);

 let arr = computeArrangementLayout({
   lines: rawLines,
   headlineCount: Math.max(1, testHl.length),
   baseHeadlineSize: baseHs,
   lhFactor,
   availHeight,
   safeZoneTop,
   footerY: fy,
   layoutMode: arrState.layout,
   densityMode: arrState.density,
   customCardHeight: arrState.cardHeight,
   customGap: arrState.gap,
   yOffset: arrState.yOffset,
   align: arrState.align,
   isRtl,
   canvasWidth: W,
   margin: m,
 });

 let scale = arr.scale;
 let fs = arr.headlineFontSize;
 let dfs = arr.cardFontSize;
 let bh = arr.cardHeight;
 let gap = arr.cardGap;
 let sep = arr.separator;
 let lh2 = arr.headlineLineHeight;
 let is2Col = arr.is2Col;
 let colWidth = arr.colWidth;
 let colGap = arr.colGap;
 let top = arr.top;
 let hy = arr.hy;

 let hl = hwrap(seg.h, fs, iw - 120);
 let dl = rawLines.flatMap(s => wrap(s, '700 ' + dfs + 'px ' + F, is2Col ? colWidth - 50 : iw - 200));

 if (hl.length !== testHl.length || (!is2Col && dl.length !== rawLines.length)) {
   arr = computeArrangementLayout({
     lines: dl,
     headlineCount: Math.max(1, hl.length),
     baseHeadlineSize: baseHs,
     lhFactor,
     availHeight,
     safeZoneTop,
     footerY: fy,
     layoutMode: arrState.layout,
     densityMode: arrState.density,
     customCardHeight: arrState.cardHeight,
     customGap: arrState.gap,
     yOffset: arrState.yOffset,
     align: arrState.align,
     isRtl,
     canvasWidth: W,
     margin: m,
   });
   scale = arr.scale;
   fs = arr.headlineFontSize;
   dfs = arr.cardFontSize;
   bh = arr.cardHeight;
   gap = arr.cardGap;
   sep = arr.separator;
   lh2 = arr.headlineLineHeight;
   is2Col = arr.is2Col;
   colWidth = arr.colWidth;
   colGap = arr.colGap;
   top = arr.top;
   hy = arr.hy;
 }

 // Detail cards rendering (1-column or 2-column grid)
 let baseBoxDetails;
 if (is2Col) {
   const gridW = 2 * colWidth + colGap;
   const gridLeft = Math.round((W - gridW) / 2);
   const rowsCount = Math.max(1, Math.ceil(dl.length / 2));
   const gridH = rowsCount * bh + (rowsCount - 1) * gap;
   baseBoxDetails = { x: gridLeft, y: top + yo, width: gridW, height: gridH };
 } else {
   const totalH = dl.length > 0 ? (dl.length * bh + (dl.length - 1) * gap) : bh;
   let maxW = 0;
   dl.forEach(s => {
     const textW = x.measureText(s).width;
     const w = Math.min(textW + Math.round(90 * scale), iw - 60);
     if (w > maxW) maxW = w;
   });
   maxW = maxW || (iw - 120);
   let minX;
   if (arrState.align === 'right') minX = (W - m - 30) - maxW;
   else if (arrState.align === 'left') minX = m + 30;
   else minX = Math.round(W / 2 - maxW / 2);
   baseBoxDetails = { x: minX, y: top + yo, width: maxW, height: totalH };
 }
 const tplDetails = templateElementsState.details || DEFAULT_TEMPLATE_ELEMENT;
 const boxDetails = computeElementBoundingBox('details', baseBoxDetails, tplDetails);
 currentTemplateBoxes.details = boxDetails;

 if (tplDetails.visible !== false) {
   x.save();
   const dtScale = tplDetails.scale || 1.0;
   if (tplDetails.align === 'center') {
     const origCx = baseBoxDetails.x + baseBoxDetails.width / 2;
     const origCy = baseBoxDetails.y + baseBoxDetails.height / 2;
     x.translate(origCx + (tplDetails.xOffset || 0), origCy + (tplDetails.yOffset || 0));
     x.scale(dtScale, dtScale);
     x.translate(-origCx, -origCy);
   } else {
     x.translate(baseBoxDetails.x + (tplDetails.xOffset || 0), baseBoxDetails.y + (tplDetails.yOffset || 0));
     x.scale(dtScale, dtScale);
     x.translate(-baseBoxDetails.x, -baseBoxDetails.y);
   }

   if (is2Col) {
     const gridW = 2 * colWidth + colGap;
     const gridLeft = Math.round((W - gridW) / 2);
     const col0X = isRtl ? (gridLeft + colWidth + colGap) : gridLeft;
     const col1X = isRtl ? gridLeft : (gridLeft + colWidth + colGap);

     dl.forEach((s, i) => {
       const e = ease(clamp((t - seg.t - .12 - i * .06) / .35));
       x.save();
       x.globalAlpha = e * ox;
       x.font = '700 ' + dfs + 'px ' + F;
       const colIdx = i % 2;
       const rowIdx = Math.floor(i / 2);
       const bx = colIdx === 0 ? col0X : col1X;
       const y = top + rowIdx * (bh + gap) + 30 * (1 - e) + yo;
       const w = colWidth;

       x.fillStyle = hexA(ST.bc, ST.bo);
       poly(bx, y, w, bh, Math.max(8, Math.round(14 * scale)));
       x.fill();
       x.fillStyle = P;
       const cardDir = detectTextDirection(s, langSpec.dir);
       const cardIsRtl = cardDir === 'rtl';
       const barW = Math.max(4, Math.round(7 * scale));
       const barX = cardIsRtl ? bx + w - barW : bx;
       x.fillRect(barX, y + Math.round(6 * scale), barW, bh - Math.round(12 * scale));
       x.fillStyle = ST.dc;
       x.direction = cardIsRtl ? 'rtl' : 'ltr';
       x.textAlign = 'center';
       x.fillText(s, bx + w / 2, y + bh / 2 + Math.round(dfs * 0.08));
       x.restore();
     });
   } else {
     dl.forEach((s, i) => {
       const e = ease(clamp((t - seg.t - .12 - i * .1) / .4));
       x.save();
       x.globalAlpha = e * ox;
       x.font = '700 ' + dfs + 'px ' + F;
       const textW = x.measureText(s).width;
       const w = Math.min(textW + Math.round(90 * scale), iw - 60);
       const y = top + i * (bh + gap) + 40 * (1 - e) + yo;

       let bx;
       if (arrState.align === 'right') {
         bx = (W - m - 30) - w;
       } else if (arrState.align === 'left') {
         bx = m + 30;
       } else {
         bx = Math.round(W / 2 - w / 2);
       }

       x.fillStyle = hexA(ST.bc, ST.bo);
       poly(bx, y, w, bh, Math.max(10, Math.round(18 * scale)));
       x.fill();
       x.fillStyle = P;
       const cardDir = detectTextDirection(s, langSpec.dir);
       const cardIsRtl = cardDir === 'rtl';
       const barW = Math.max(4, Math.round(8 * scale));
       const barX = cardIsRtl ? bx + w - barW : bx;
       x.fillRect(barX, y + Math.round(8 * scale), barW, bh - Math.round(16 * scale));
       x.fillStyle = ST.dc;
       x.direction = cardIsRtl ? 'rtl' : 'ltr';
       x.textAlign = 'center';
       x.fillText(s, bx + w / 2, y + bh / 2 + Math.round(dfs * 0.08));
       x.restore();
     });
   }
   x.restore();
 }

 // Headline text flow (hl.forEach)
 const hlBoxH = Math.max(60, Math.round((top - Math.round(sep * 0.5)) - hy));
 const baseBoxHeadline = {
   x: Math.round(W / 2 - (iw - 120) / 2),
   y: Math.round(hy),
   width: iw - 120,
   height: hlBoxH
 };
 const tplHeadline = templateElementsState.headline || DEFAULT_TEMPLATE_ELEMENT;
 const boxHeadline = computeElementBoundingBox('headline', baseBoxHeadline, tplHeadline);
 currentTemplateBoxes.headline = boxHeadline;

 if (tplHeadline.visible !== false) {
   x.save();
   const hlScale = tplHeadline.scale || 1.0;
   if (tplHeadline.align === 'center') {
     const origCx = baseBoxHeadline.x + baseBoxHeadline.width / 2;
     const origCy = baseBoxHeadline.y + baseBoxHeadline.height / 2;
     x.translate(origCx + (tplHeadline.xOffset || 0), origCy + (tplHeadline.yOffset || 0));
     x.scale(hlScale, hlScale);
     x.translate(-origCx, -origCy);
   } else {
     x.translate(baseBoxHeadline.x + (tplHeadline.xOffset || 0), baseBoxHeadline.y + (tplHeadline.yOffset || 0));
     x.scale(hlScale, hlScale);
     x.translate(-baseBoxHeadline.x, -baseBoxHeadline.y);
   }

   const animKind=($('animStyle')&&$('animStyle').value)||'pop';
   const elapsed=Math.max(0,t-seg.t);
   const mot=mode==='video'?getSubtitleMotion(animKind,elapsed,0.45,seg.h):{alpha:1,scale:1,translateY:0,visibleText:seg.h};
   const ea=ease(clamp((t-seg.t)/.45));
   const headlineDir = detectTextDirection(seg.h, langSpec.dir);
   const headlineIsRtl = (headlineDir === 'rtl');
   x.save();
   x.globalAlpha=mot.alpha*ox;
   x.translate(0,mot.translateY+yo);
   if(mot.scale!==1){x.translate(W/2,top-sep/2);x.scale(mot.scale,mot.scale);x.translate(-W/2,-(top-sep/2))}
   x.font='900 '+fs+'px '+F;
   x.direction = headlineIsRtl ? 'rtl' : 'ltr';
   x.textAlign = headlineIsRtl ? 'right' : 'left';
   x.shadowColor='rgba(0,0,0,.8)';
   x.shadowBlur=Math.round(16*scale);
   const sp=x.measureText(' ').width;
   hl.forEach((ln,i)=>{
     const ch=[];
     ln.forEach(([w,f])=>{
       const c=ch[ch.length-1];
       if(c && c.f===f){
         const cjkJoin = isCJK(c.t.slice(-1)) && isCJK(w.slice(0, 1));
         const punctJoin = isPunctuation(w);
         c.t += (cjkJoin || punctJoin ? '' : ' ') + w;
       }else{
         ch.push({t:w,f});
       }
     });
     const ws=ch.map(c=>x.measureText(c.t).width);
     const chunkSp = (k) => {
       if(k >= ch.length - 1) return 0;
       if(isCJK(ch[k].t.slice(-1)) && isCJK(ch[k+1].t.slice(0,1))) return 0;
       if(isPunctuation(ch[k+1].t)) return 0;
       return sp;
     };
     let totalWidth = ws.reduce((a,b)=>a+b,0);
     for(let k=0; k<ch.length-1; k++) totalWidth += chunkSp(k);

     if(headlineIsRtl){
       let cu = W/2 + totalWidth / 2;
       ch.forEach((c,k)=>{
         x.fillStyle=colFor(c.f);
         x.fillText(c.t,cu,hy+lh2*i+lh2/2);
         cu -= ws[k] + chunkSp(k);
       });
     }else{
       let cu = W/2 - totalWidth / 2;
       ch.forEach((c,k)=>{
         x.fillStyle=colFor(c.f);
         x.fillText(c.t,cu,hy+lh2*i+lh2/2);
         cu += ws[k] + chunkSp(k);
       });
     }
   });
   x.shadowBlur=0;
   x.direction = headlineIsRtl ? 'rtl' : 'ltr';
   x.textAlign='center';
   x.fillStyle=P;
   const sepW = Math.round(140 * scale);
   x.fillRect(W/2 - (sepW/2)*ea, top - Math.round(sep*0.75), sepW*ea, Math.max(4, Math.round(6*scale)));
   x.restore();
   x.restore();
 }
}

 // Template Element Interactive Selection Bounding Box & Handles
 const isTplInteractive = $('tplInteractiveMode') ? $('tplInteractiveMode').checked : true;
 if (shouldDrawSelectionGizmos({ isExporting: Boolean(EX), isRecording: Boolean(REC), isInteractive: isTplInteractive, selectionSize: selectedTemplateElementIds ? selectedTemplateElementIds.size : 0 })) {
   // 1. Draw dashed outline for each selected element
   selectedTemplateElementIds.forEach(id => {
     const box = currentTemplateBoxes[id];
     if (box && box.visible !== false && box.width > 0 && box.height > 0) {
       x.save();
       x.strokeStyle = '#7c6fff';
       x.lineWidth = selectedTemplateElementIds.size === 1 ? 2.5 : 1.8;
       x.shadowColor = 'rgba(124, 111, 255, 0.6)';
       x.shadowBlur = 8;
       x.setLineDash([8, 6]);
       x.strokeRect(box.x, box.y, box.width, box.height);
       x.restore();
     }
   });

   // 2. If single element selected, draw its 8 handles and floating label badge
   if (selectedTemplateElementIds.size === 1) {
     const selId = Array.from(selectedTemplateElementIds)[0];
     const selBox = currentTemplateBoxes[selId];
     if (selBox && selBox.visible !== false && selBox.width > 0 && selBox.height > 0) {
       x.save();
       const hpts = [
         [selBox.x, selBox.y],
         [selBox.x + selBox.width, selBox.y],
         [selBox.x, selBox.y + selBox.height],
         [selBox.x + selBox.width, selBox.y + selBox.height],
         [selBox.x + selBox.width / 2, selBox.y],
         [selBox.x + selBox.width / 2, selBox.y + selBox.height],
         [selBox.x, selBox.y + selBox.height / 2],
         [selBox.x + selBox.width, selBox.y + selBox.height / 2],
       ];
       x.fillStyle = '#ffffff';
       x.strokeStyle = '#7c6fff';
       x.lineWidth = 2;
       hpts.forEach(([hx, hy]) => {
         x.beginPath();
         x.rect(hx - 6, hy - 6, 12, 12);
         x.fill();
         x.stroke();
       });

       const elemBadgeNames = {
         brand: curLang === 'ar' ? '🏢 الشعار والهوية' : '🏢 Brand Box',
         tag: curLang === 'ar' ? '🏷️ التاغ' : '🏷️ Tag Pill',
         source: curLang === 'ar' ? '📰 المصدر' : '📰 Source Badge',
         headline: curLang === 'ar' ? '📢 العنوان الرئيسي' : '📢 Main Headline',
         details: curLang === 'ar' ? '🃏 كروت التفاصيل' : '🃏 Detail Cards',
         platforms: curLang === 'ar' ? '🎮 المنصات' : '🎮 Platform Badges',
         footer: curLang === 'ar' ? '⚡ التذييل' : '⚡ Footer Handle',
       };
       const badgeText = elemBadgeNames[selId] || selId;
       x.font = '700 16px ' + F;
       const bTextW = x.measureText(badgeText).width;
       const bBoxW = bTextW + 20;
       const bBoxH = 28;
       const bBoxX = Math.max(m, Math.min(W - m - bBoxW, selBox.x));
       const bBoxY = selBox.y - bBoxH - 8 > m ? selBox.y - bBoxH - 8 : selBox.y + selBox.height + 8;
       x.fillStyle = '#7c6fff';
       x.beginPath();
       if (typeof x.roundRect === 'function') {
         x.roundRect(bBoxX, bBoxY, bBoxW, bBoxH, 6);
       } else {
         x.rect(bBoxX, bBoxY, bBoxW, bBoxH);
       }
       x.fill();
       x.fillStyle = '#ffffff';
       x.textAlign = 'center';
       x.textBaseline = 'middle';
       x.direction = 'ltr';
       x.fillText(badgeText, bBoxX + bBoxW / 2, bBoxY + bBoxH / 2);
       x.restore();
     }
   } else if (selectedTemplateElementIds.size >= 2) {
     // 3. Multi-element group master bounding box, 8 master handles, and group badge
     const groupUnion = computeGroupBoundingBox(selectedTemplateElementIds, currentTemplateBoxes);
     if (groupUnion) {
       x.save();
       x.strokeStyle = '#7c6fff';
       x.lineWidth = 2.8;
       x.shadowColor = 'rgba(124, 111, 255, 0.85)';
       x.shadowBlur = 14;
       x.setLineDash([10, 6]);
       x.strokeRect(groupUnion.x, groupUnion.y, groupUnion.width, groupUnion.height);
       x.setLineDash([]);
       x.shadowBlur = 0;

       const ghpts = [
         [groupUnion.x, groupUnion.y],
         [groupUnion.x + groupUnion.width, groupUnion.y],
         [groupUnion.x, groupUnion.y + groupUnion.height],
         [groupUnion.x + groupUnion.width, groupUnion.y + groupUnion.height],
         [groupUnion.x + groupUnion.width / 2, groupUnion.y],
         [groupUnion.x + groupUnion.width / 2, groupUnion.y + groupUnion.height],
         [groupUnion.x, groupUnion.y + groupUnion.height / 2],
         [groupUnion.x + groupUnion.width, groupUnion.y + groupUnion.height / 2],
       ];
       x.fillStyle = '#ffffff';
       x.strokeStyle = '#7c6fff';
       x.lineWidth = 2.5;
       ghpts.forEach(([hx, hy]) => {
         x.beginPath();
         x.rect(hx - 7, hy - 7, 14, 14);
         x.fill();
         x.stroke();
       });

       const groupBadgeText = curLang === 'ar'
         ? `🎯 تم تحديد ${selectedTemplateElementIds.size} عناصر (اسحب للتحريك الجماعي)`
         : `🎯 ${selectedTemplateElementIds.size} Elements Selected (Drag to Move Group)`;
       x.font = '700 16px ' + F;
       const gbTextW = x.measureText(groupBadgeText).width;
       const gbBoxW = gbTextW + 24;
       const gbBoxH = 30;
       const gbBoxX = Math.max(m, Math.min(W - m - gbBoxW, groupUnion.x));
       const gbBoxY = groupUnion.y - gbBoxH - 10 > m ? groupUnion.y - gbBoxH - 10 : groupUnion.y + groupUnion.height + 10;
       x.fillStyle = '#7c6fff';
       x.beginPath();
       if (typeof x.roundRect === 'function') {
         x.roundRect(gbBoxX, gbBoxY, gbBoxW, gbBoxH, 6);
       } else {
         x.rect(gbBoxX, gbBoxY, gbBoxW, gbBoxH);
       }
       x.fill();
       x.fillStyle = '#ffffff';
       x.textAlign = 'center';
       x.textBaseline = 'middle';
       x.direction = 'ltr';
       x.fillText(groupBadgeText, gbBoxX + gbBoxW / 2, gbBoxY + gbBoxH / 2);
       x.restore();
     }
   }
 }

 if($('tf').checked&&!EX&&!REC){const r=rectNow();if(r){x.save();x.strokeStyle='#fff';x.lineWidth=2;x.setLineDash([10,8]);x.strokeRect(r.x,r.y,r.w,r.h);x.setLineDash([]);x.fillStyle='#fff';x.strokeStyle=P;x.lineWidth=3;
  [[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h],[r.x+r.w/2,r.y],[r.x+r.w/2,r.y+r.h],[r.x,r.y+r.h/2],[r.x+r.w,r.y+r.h/2]].forEach(([a,b])=>{x.beginPath();x.rect(a-11,b-11,22,22);x.fill();x.stroke()});x.restore()}}
 if($('sf').checked&&!EX&&!REC){x.save();x.fillStyle='rgba(255,60,60,.28)';x.strokeStyle='#ff5a5a';x.lineWidth=2;x.setLineDash([12,10]);
  if(W/H>.75){const sd=(W-H*.75)/2;x.fillRect(0,0,sd,H);x.fillRect(W-sd,0,sd,H);x.strokeRect(sd,2,W-2*sd,H-4)}
  else{const tp=(H-W/.75)/2;x.fillRect(0,0,W,tp);x.fillRect(0,H-tp,W,tp);x.strokeRect(2,tp,W-4,H-2*tp)}x.restore()}
}
function syncMultitrackPlayback(t, isPlaying){
  const activeMtState = (TL && TL.getState) ? TL.getState() : multitrackState;
  if (!activeMtState || !activeMtState.tracks) return;
  const anySolo = isAnySoloActive(activeMtState);

  // Map unique physical DOM media elements to their aggregated active playback state
  const elementStates = new Map();

  for (const track of Object.values(activeMtState.tracks)) {
    if (!Array.isArray(track.clips)) continue;
    for (const clip of track.clips) {
      const el = clip.videoElement || clip.audioElement;
      if (!el) continue;

      const isActive = (t >= clip.start && t < (clip.start + clip.duration));
      if (!elementStates.has(el)) {
        elementStates.set(el, { isActive: false, targetMediaTime: 0, clip, track });
      }

      if (isActive) {
        const targetMediaTime = Math.max(0, (t - clip.start) + (clip.sourceOffset || 0));
        elementStates.set(el, { isActive: true, targetMediaTime, clip, track });
      }

      if (AC) {
        audioMixer.syncVolume(clip.id, {
          clip,
          track,
          anySoloActive: anySolo,
          masterVolume: activeMtState.masterVolume,
          masterMute: activeMtState.masterMute,
          currentTime: t
        });
      }
    }
  }

  // Issue playback commands ONCE per unique physical DOM element
  for (const [el, entry] of elementStates.entries()) {
    if (entry.isActive) {
      if (isPlaying) {
        if (el.paused) {
          if (!el.seeking) el.currentTime = entry.targetMediaTime;
          const p = el.play();
          if (p && typeof p.catch === 'function') {
            p.catch(err => {
              if (err && err.name !== 'AbortError') {
                console.warn('Playback resume notice:', err.message || err);
              }
            });
          }
        } else if (!el.seeking && Math.abs(el.currentTime - entry.targetMediaTime) > 0.75) {
          el.currentTime = entry.targetMediaTime;
        }
      } else {
        if (!el.paused) el.pause();
        if (!el.seeking && Math.abs(el.currentTime - entry.targetMediaTime) > 0.05) {
          el.currentTime = entry.targetMediaTime;
        }
      }
    } else {
      // ONLY pause if NO clip referencing this element is active at time t
      if (!el.paused) {
        el.pause();
      }
    }
  }
}

function loop(){
  if(mode==='edit'){requestAnimationFrame(loop);return}
  if(REC){
    // Suppress loop drawing while recording to prevent duplicate canvas redraw thrashing
    requestAnimationFrame(loop);
    return;
  }
  dimSync();
  const nowMs = performance.now();
  const deltaSec = Math.max(0, Math.min(0.2, (nowMs - lastLoopTimestamp) / 1000));
  lastLoopTimestamp = nowMs;

  const totalDur = tout();

  if(mode==='video'){
    if (isTimelinePlaying && !REC) {
      const vSpeed = (+($('vSpeed')?.value)) || 1;
      timelineTime += deltaSec * vSpeed;

      if (timelineTime >= totalDur) {
        timelineTime = totalDur;
        togglePlay(false);
      }
    }

    const t = timelineTime;
    draw(t);
    syncMultitrackPlayback(t, isTimelinePlaying);
    if(document.activeElement!==$('sc') && $('sc')){
      $('sc').max = getTimelineDuration();
      $('sc').value = t;
    }
    if($('tm')) $('tm').textContent = fmt(t)+' / '+fmt(getTimelineDuration());
    if(TL) TL.tick(t, isTimelinePlaying);
  } else {
    draw(1e6);
  }
  requestAnimationFrame(loop);
}
loop();
const seek=t=>new Promise(r=>{
  seekTimeline(t);
  if(!vd.src || Math.abs((vd.currentTime || 0) - t) < 0.05 || !vd.duration) return r();
  vd.onseeked=()=>{vd.onseeked=null;r()};
  vd.currentTime=Math.min(t, vd.duration || 0);
});
async function saveBlob(b,n){
 try{const f=new File([b],n,{type:b.type});
  const phone=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
  if(phone&&navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f]});return}
 }catch(e){if(e&&e.name==='AbortError')return}
 localSave(b,n)}
function localSave(b,n){const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=n;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),8000)}
async function exportVideo(options = {}){
  if (options && options.isTemplateOverlay) {
    return exportTemplateVideo(options);
  }
  const m=$('msg');
  const activeMtState = (TL && TL.getState) ? TL.getState() : multitrackState;
  const hasTimelineVideo = activeMtState && Object.values(activeMtState.tracks).some(trk => (trk.type === 'video' || String(trk.id).startsWith('v')) && (trk.clips || []).some(c => (c.videoElement && c.videoElement.videoWidth) || c.src));
  if(!vd.videoWidth && !hasTimelineVideo){
    openTemplateVideoModal();
    m.textContent = curLang === 'ar'
      ? 'لم يتم رفع فيديو خلفية. يمكنك تصدير القالب كفيديو كروما خضراء أو شفاف للتركيب في بريمير وكاب كات!'
      : 'No background video uploaded. You can export the template as a Chroma / Transparent video overlay!';
    return;
  }
  const requestedFormat = ($('vExFmt')?.value || $('vSidebarFmt')?.value || 'mp4').toLowerCase();

  if (typeof MediaRecorder === 'undefined') {
    m.textContent = curLang === 'ar' ? 'المتصفح لا يدعم التسجيل، استخدم Chrome أو Edge.' : 'Browser does not support recording, use Chrome or Edge.';
    return;
  }
  let step = 'setup';
  try {
    if ((!vd.src || !vd.videoWidth) && hasTimelineVideo) {
      for (const trk of Object.values(activeMtState.tracks)) {
        if (trk.type === 'video' || String(trk.id).startsWith('v')) {
          const foundClip = (trk.clips || []).find(c => c.src || (c.videoElement && c.videoElement.src));
          if (foundClip) {
            vd.src = foundClip.src || foundClip.videoElement.src;
            await new Promise(r => { vd.onloadedmetadata = r; vd.onerror = r; setTimeout(r, 1200); });
            break;
          }
        }
      }
    }
    aud();
    if (audioMixer) {
      await audioMixer.resume();
      attachAllMultitrackAudioSources();
      audioMixer.muteSpeakers(true);
      if (audioMixer.masterGain) {
        audioMixer.masterGain.gain.value = 1.0;
      }
    }
    if (vd.src) {
      vd.muted = false;
      vd.pause();
      if (audioMixer && !audioMixer.sources.has('clip_v1_base')) {
        audioMixer.attachTrackSource('clip_v1_base', vd, 'v1');
      }
    }
    const tin = +$('ti').value || 0;
    const maxDur = activeMtState?.duration || vd.duration || 10;
    const baseTo = Math.min(tout() || maxDur, maxDur);
    const hasOutro = Boolean(outroState.enabled && (outroState.image || outroState.imageDataUrl));
    const outroDur = hasOutro ? clampOutroDuration(outroState.duration) : 0;
    const to = baseTo + outroDur;
    const fps = +($('vFps') && $('vFps').value) || 30;
    const bitrate = +($('vBitrate') && $('vBitrate').value) || 6e6;

    EX = REC = 1;
    timelineTime = tin;
    draw(tin);
    if (vd.src) await seek(tin);
    draw(tin);
    syncMultitrackPlayback(tin, false);

    const cs = cv.captureStream(fps);
    const recTracks = audioMixer ? audioMixer.getRecordAudioTracks() : [];
    if (recTracks.length > 0) {
      recTracks.forEach(k => cs.addTrack(k));
    } else if (DS && DS.stream) {
      DS.stream.getAudioTracks().forEach(k => cs.addTrack(k));
    }
    if (cs.getAudioTracks().length === 0 && typeof vd.captureStream === 'function') {
      try {
        const vdStream = vd.captureStream();
        if (vdStream) {
          vdStream.getAudioTracks().forEach(k => cs.addTrack(k));
        }
      } catch { /* ignore */ }
    }

    const mp4Mimes = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1',
      'video/mp4;codecs=h264,aac',
      'video/mp4'
    ];
    const webmMimes = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    const preferredMimes = requestedFormat === 'webm'
      ? [...webmMimes, ...mp4Mimes]
      : [...mp4Mimes, ...webmMimes];

    const mt = preferredMimes.find(k => MediaRecorder.isTypeSupported(k)) || '';
    const ch = [];
    const r = new MediaRecorder(cs, mt ? { mimeType: mt, videoBitsPerSecond: bitrate } : { videoBitsPerSecond: bitrate });
    r.ondataavailable = e => { if (e.data.size) ch.push(e.data); };
    const done = new Promise(z => { r.onstop = z; });

    step = 'record';
    draw(tin);
    r.start(250);
    draw(tin);

    if (vd.src && vd.duration > 0 && tin < vd.duration) {
      vd.currentTime = tin;
      vd.play().catch(() => {});
    }
    syncMultitrackPlayback(tin, true);

    let recCurrentTime = tin;
    let lastUiUpdate = 0;
    const ivStart = performance.now();

    await new Promise(resolveRec => {
      let animId;
      function recordFrame(now) {
        if (!REC) {
          resolveRec();
          return;
        }
        const elapsed = (now - ivStart) / 1000;
        recCurrentTime = Math.min(to, tin + elapsed);
        timelineTime = recCurrentTime;

        if (hasOutro && outroState.image && recCurrentTime > baseTo) {
          const outroProg = getOutroProgressAtTime(recCurrentTime, baseTo, outroDur);
          if (outroProg < 0.35 && outroState.transition === 'crossfade') {
            draw(baseTo);
          }
          x.save();
          const mMargin = FM(), iw = W - 2 * mMargin, ih = H - 2 * mMargin, CH = Math.min(70, 24 + mMargin);
          poly(mMargin, mMargin, iw, ih, CH);
          x.clip();
          renderOutroFrame(x, W, H, outroState.image, outroProg, outroState.effect, {
            transition: outroState.transition,
            transitionDuration: outroState.transitionDuration,
            duration: outroDur,
            bgStyle: outroState.bgStyle,
            accentColor: P
          });
          x.restore();
          x.save();
          x.strokeStyle = hexA(P, 0.4);
          x.lineWidth = 3;
          poly(mMargin, mMargin, iw, ih, CH);
          x.stroke();
          x.restore();
          if (vd.src && !vd.paused) vd.pause();
          syncMultitrackPlayback(baseTo, false);
        } else {
          draw(recCurrentTime);
          syncMultitrackPlayback(recCurrentTime, true);
        }

        const nowTime = performance.now();
        if (nowTime - lastUiUpdate > 250) {
          lastUiUpdate = nowTime;
          const isOutroRec = hasOutro && recCurrentTime > baseTo;
          const statusPrefix = isOutroRec
            ? (curLang === 'ar' ? 'جاري تسجيل شاشة النهاية (Outro)... ' : 'Recording outro... ')
            : (curLang === 'ar' ? 'جاري تصدير الفيديو... ' : 'Exporting video... ');
          m.textContent = statusPrefix + (recCurrentTime - tin).toFixed(1) + ' / ' + (to - tin).toFixed(1) + (curLang === 'ar' ? ' ثانية' : 's');
        }

        if (recCurrentTime >= to) {
          resolveRec();
        } else {
          animId = requestAnimationFrame(recordFrame);
        }
      }
      animId = requestAnimationFrame(recordFrame);
    });

    if (vd.src && !vd.paused) vd.pause();
    syncMultitrackPlayback(to, false);
    r.stop();
    await done;
    EX = REC = 0;
    if (audioMixer) audioMixer.muteSpeakers(false);
    applyVol();
    draw(timelineTime);

    const ty = r.mimeType || mt || (requestedFormat === 'mp4' ? 'video/mp4' : 'video/webm');
    const isMp4 = ty.includes('mp4') || requestedFormat === 'mp4';
    const ext = isMp4 ? 'mp4' : 'webm';
    const b = new Blob(ch, { type: ty });
    const activeTab = getActiveTab(projectTabsState);
    const projTitle = (activeTab?.title || $('nm')?.value || 'hood-media-video').trim();
    const safeName = projTitle.replace(/[^\w\u0600-\u06FF-]/g, '_') || 'hood-media-video';
    const n = safeName + '.' + ext;
    step = 'save';
    await saveBlob(b, n);
    m.textContent = isMp4
      ? (curLang === 'ar' ? 'تم حفظ وتصدير الفيديو بصيغة MP4 مع الصوت الكامل بنجاح! 🎬' : 'Video exported in MP4 format with full audio successfully! 🎬')
      : (curLang === 'ar' ? 'تم تصدير الفيديو بصيغة WebM مع الصوت الكامل بنجاح!' : 'Video exported as WebM with full audio successfully!');
  } catch(e) {
    EX = REC = 0;
    if (vd.src && !vd.paused) vd.pause();
    if (audioMixer) audioMixer.muteSpeakers(false);
    applyVol();
    draw(timelineTime);
    m.textContent = e && e.code === 'declined'
      ? (curLang === 'ar' ? 'تم إلغاء التنزيل.' : 'Download cancelled.')
      : (curLang === 'ar' ? 'تعذّر التصدير (' : 'Export failed (') + step + '): ' + ((e && e.message) || e);
  }
}

async function exportTemplateVideo(options = {}) {
  const m = $('msg');
  const mode = String(options.mode || 'green').toLowerCase();
  const isAlpha = mode === 'alpha';
  const fps = Number(options.fps) === 60 ? 60 : 30;
  const bitrate = +($('vBitrate') && $('vBitrate').value) || 8e6;
  const includeGradient = Boolean(options.includeGradient);
  const requestedFormat = isAlpha ? 'webm' : (options.format || $('vExFmt')?.value || 'mp4').toLowerCase();

  if (typeof MediaRecorder === 'undefined') {
    m.textContent = curLang === 'ar' ? 'المتصفح لا يدعم التسجيل، استخدم Chrome أو Edge.' : 'Browser does not support recording, use Chrome or Edge.';
    return;
  }

  const baseDur = (Number(options.duration) > 0)
    ? Number(options.duration)
    : getTemplateOverlayDuration(segs, +$('to')?.value);
  const hasOutro = Boolean(outroState.enabled && (outroState.image || outroState.imageDataUrl));
  const outroDur = hasOutro ? clampOutroDuration(outroState.duration) : 0;

  const tin = 0;
  const to = Math.max(2.0, baseDur) + outroDur;

  let step = 'setup';
  try {
    aud();
    if (audioMixer) {
      await audioMixer.resume();
      attachAllMultitrackAudioSources();
      audioMixer.muteSpeakers(true);
      if (audioMixer.masterGain) {
        audioMixer.masterGain.gain.value = 1.0;
      }
    }

    templateOverlayExportConfig = resolveTemplateVideoExportConfig({
      mode,
      fps,
      includeGradient
    });

    EX = REC = 1;
    timelineTime = tin;
    draw(tin);

    const cs = cv.captureStream(fps);
    const recTracks = audioMixer ? audioMixer.getRecordAudioTracks() : [];
    if (recTracks.length > 0) {
      recTracks.forEach(k => cs.addTrack(k));
    } else if (DS && DS.stream) {
      DS.stream.getAudioTracks().forEach(k => cs.addTrack(k));
    }

    const preferredMimes = getExportMimeType(requestedFormat, isAlpha);
    const mt = preferredMimes.find(k => MediaRecorder.isTypeSupported(k)) || '';

    const ch = [];
    const r = new MediaRecorder(cs, mt ? { mimeType: mt, videoBitsPerSecond: bitrate } : { videoBitsPerSecond: bitrate });
    r.ondataavailable = e => { if (e.data.size) ch.push(e.data); };
    const done = new Promise(z => { r.onstop = z; });

    step = 'record';
    draw(tin);
    r.start(250);
    draw(tin);

    let recCurrentTime = tin;
    let lastUiUpdate = 0;
    const ivStart = performance.now();

    await new Promise(resolveRec => {
      let animId;
      function recordFrame(now) {
        if (!REC) {
          resolveRec();
          return;
        }
        const elapsed = (now - ivStart) / 1000;
        recCurrentTime = Math.min(to, tin + elapsed);
        timelineTime = recCurrentTime;

        if (hasOutro && outroState.image && recCurrentTime > Math.max(2.0, baseDur)) {
          const outroProg = getOutroProgressAtTime(recCurrentTime, Math.max(2.0, baseDur), outroDur);
          if (outroProg < 0.35 && outroState.transition === 'crossfade') {
            draw(Math.max(2.0, baseDur));
          }
          x.save();
          const mMargin = FM(), iw = W - 2 * mMargin, ih = H - 2 * mMargin, CH = Math.min(70, 24 + mMargin);
          poly(mMargin, mMargin, iw, ih, CH);
          x.clip();
          renderOutroFrame(x, W, H, outroState.image, outroProg, outroState.effect, {
            transition: outroState.transition,
            transitionDuration: outroState.transitionDuration,
            duration: outroDur,
            bgStyle: outroState.bgStyle,
            accentColor: P
          });
          x.restore();
          x.save();
          x.strokeStyle = hexA(P, 0.4);
          x.lineWidth = 3;
          poly(mMargin, mMargin, iw, ih, CH);
          x.stroke();
          x.restore();
          syncMultitrackPlayback(Math.max(2.0, baseDur), false);
        } else {
          draw(recCurrentTime);
          syncMultitrackPlayback(recCurrentTime, true);
        }

        const nowTime = performance.now();
        if (nowTime - lastUiUpdate > 250) {
          lastUiUpdate = nowTime;
          const isOutroRec = hasOutro && recCurrentTime > Math.max(2.0, baseDur);
          const modeLabel = isAlpha
            ? (curLang === 'ar' ? 'شفاف' : 'Alpha')
            : (mode === 'blue' ? (curLang === 'ar' ? 'كروما زرقاء' : 'Blue Screen') : (curLang === 'ar' ? 'كروما خضراء' : 'Green Screen'));
          const statusPrefix = isOutroRec
            ? (curLang === 'ar' ? 'جاري تسجيل شاشة النهاية (Outro)... ' : 'Recording outro... ')
            : (curLang === 'ar' ? `جاري تسجيل فيديو القالب (${modeLabel})... ` : `Recording template video (${modeLabel})... `);
          m.textContent = statusPrefix +
            recCurrentTime.toFixed(1) + ' / ' + to.toFixed(1) + (curLang === 'ar' ? ' ثانية' : 's');
        }

        if (recCurrentTime >= to) {
          resolveRec();
        } else {
          animId = requestAnimationFrame(recordFrame);
        }
      }
      animId = requestAnimationFrame(recordFrame);
    });

    syncMultitrackPlayback(to, false);
    r.stop();
    await done;

    EX = REC = 0;
    if (audioMixer) audioMixer.muteSpeakers(false);
    applyVol();

    const ty = r.mimeType || mt || (requestedFormat === 'mp4' ? 'video/mp4' : 'video/webm');
    const isMp4 = ty.includes('mp4') || (!isAlpha && requestedFormat === 'mp4');
    const ext = isMp4 ? 'mp4' : 'webm';
    const b = new Blob(ch, { type: ty });

    const activeTab = getActiveTab(projectTabsState);
    const projTitle = (activeTab?.title || $('nm')?.value || 'hood-news-template').trim();
    const safeName = projTitle.replace(/[^\w\u0600-\u06FF-]/g, '_') || 'hood-news-template';
    const modeSuffix = isAlpha ? 'transparent-alpha' : (mode === 'blue' ? 'bluescreen' : 'greenscreen');
    const n = `${safeName}-${modeSuffix}.${ext}`;

    step = 'save';
    await saveBlob(b, n);
    m.textContent = curLang === 'ar'
      ? `تم تصدير فيديو القالب (${mode === 'alpha' ? 'شفاف بدون خلفية' : 'كروما خضراء'}) بنجاح! جاهز للاستخدام في Premiere و CapCut 🎬`
      : `Template overlay video (${mode === 'alpha' ? 'Transparent Alpha' : 'Chroma Screen'}) exported successfully! Ready for Premiere & CapCut 🎬`;
  } catch(e) {
    EX = REC = 0;
    if (audioMixer) audioMixer.muteSpeakers(false);
    applyVol();
    m.textContent = e && e.code === 'declined'
      ? (curLang === 'ar' ? 'تم إلغاء التنزيل.' : 'Download cancelled.')
      : (curLang === 'ar' ? 'تعذّر التصدير (' : 'Export failed (') + step + '): ' + ((e && e.message) || e);
  } finally {
    templateOverlayExportConfig = null;
    draw(timelineTime);
  }
}

function openTemplateVideoModal() {
  const dlg = $('dlgTemplateVideoExport');
  if (!dlg) return;
  const durSec = getTemplateOverlayDuration(segs, +$('to')?.value);
  if ($('tplVideoDurDisplay')) {
    const segCount = Array.isArray(segs) ? segs.length : 1;
    const countLabel = curLang === 'ar' ? `${segCount} مقاطع ترجمة` : `${segCount} caption segments`;
    $('tplVideoDurDisplay').textContent = `${formatDurationDisplay(durSec)} (${countLabel})`;
  }
  if ($('tplVideoCustomDur') && !$('tplVideoCustomDur').value) {
    $('tplVideoCustomDur').placeholder = durSec.toFixed(1);
  }
  if ($('tplVideoStatus')) {
    $('tplVideoStatus').textContent = curLang === 'ar' ? 'جاهز للتصدير' : 'Ready to export';
    $('tplVideoStatus').className = 'pub-webhook-status';
  }
  dlg.showModal();
}

function initTemplateVideoExportEvents() {
  const dlg = $('dlgTemplateVideoExport');
  if ($('btnExportTemplateVideo')) {
    $('btnExportTemplateVideo').onclick = () => openTemplateVideoModal();
  }
  if ($('btnExportTemplateVideoSidebar')) {
    $('btnExportTemplateVideoSidebar').onclick = () => openTemplateVideoModal();
  }
  if ($('closeTemplateVideo')) {
    $('closeTemplateVideo').onclick = () => { if (dlg) dlg.close(); };
  }
  if ($('btnCancelTemplateExport')) {
    $('btnCancelTemplateExport').onclick = () => { if (dlg) dlg.close(); };
  }
  if ($('btnStartTemplateExport')) {
    $('btnStartTemplateExport').onclick = async () => {
      const mode = document.querySelector('input[name="tplOverlayMode"]:checked')?.value || 'green';
      const customDurVal = +$('tplVideoCustomDur')?.value;
      const durSec = customDurVal > 0 ? customDurVal : getTemplateOverlayDuration(segs, +$('to')?.value);
      const fps = +$('tplVideoFps')?.value || 30;
      const format = mode === 'alpha' ? 'webm' : ($('tplVideoFormat')?.value || 'mp4');
      const includeGradient = Boolean($('tplVideoGradient')?.checked);

      if (dlg) dlg.close();

      await exportTemplateVideo({
        mode,
        duration: durSec,
        fps,
        format,
        includeGradient
      });
    };
  }

  document.querySelectorAll('input[name="tplOverlayMode"]').forEach(radio => {
    radio.addEventListener('change', e => {
      const isAlpha = e.target.value === 'alpha';
      if ($('tplVideoFormat')) {
        if (isAlpha) {
          $('tplVideoFormat').value = 'webm';
          $('tplVideoFormat').disabled = true;
        } else {
          $('tplVideoFormat').disabled = false;
        }
      }
    });
  });
}

function updateOutroUI() {
  const chkEnable = $('chkOutroEnable');
  const group = $('outroControlsGroup');
  const emptyState = $('outroEmptyState');
  const previewState = $('outroPreviewState');
  const thumbImg = $('outroThumbImg');
  const selEffect = $('selOutroEffect');
  const rngDuration = $('rngOutroDuration');
  const lblDuration = $('lblOutroDurationVal');
  const selTransition = $('selOutroTransition');
  const selBgStyle = $('selOutroBgStyle');

  if (chkEnable) chkEnable.checked = Boolean(outroState.enabled);
  if (group) group.classList.toggle('is-disabled', !outroState.enabled);
  if (selEffect) selEffect.value = outroState.effect || 'zoom-glow';
  if (rngDuration) rngDuration.value = outroState.duration || 2.5;
  if (lblDuration) lblDuration.textContent = `${(outroState.duration || 2.5).toFixed(1)}s`;
  if (selTransition) selTransition.value = outroState.transition || 'crossfade';
  if (selBgStyle) selBgStyle.value = outroState.bgStyle || 'blur';

  if (outroState.image || outroState.imageDataUrl) {
    if (emptyState) emptyState.style.display = 'none';
    if (previewState) previewState.style.display = 'flex';
    if (thumbImg) thumbImg.src = outroState.imageDataUrl || (outroState.image ? outroState.image.src : '');
  } else {
    if (emptyState) emptyState.style.display = 'flex';
    if (previewState) previewState.style.display = 'none';
    if (thumbImg) thumbImg.src = '';
  }
}

function previewOutro() {
  if (!outroState.image && !outroState.imageDataUrl) {
    $('msg').textContent = curLang === 'ar' ? 'يرجى اختيار أو رفع صورة شاشة النهاية أولاً 🖼️' : 'Please upload an outro image first 🖼️';
    if ($('secOutro')) $('secOutro').open = true;
    if ($('outroDropCard')) $('outroDropCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  if (isPreviewingOutro) {
    stopOutroPreview();
    return;
  }

  if (!outroState.image && outroState.imageDataUrl) {
    const im = new Image();
    im.onload = () => {
      outroState.image = im;
      previewOutro();
    };
    im.src = outroState.imageDataUrl;
    return;
  }

  isPreviewingOutro = true;
  if ($('btnPreviewOutro')) {
    $('btnPreviewOutro').innerHTML = `<span class="btn-icon">⏹️</span> ${curLang === 'ar' ? 'إيقاف المعاينة' : 'Stop Preview'}`;
    $('btnPreviewOutro').classList.add('active');
  }

  const durSec = clampOutroDuration(outroState.duration);
  const startMs = performance.now();

  function animLoop(now) {
    if (!isPreviewingOutro) return;
    const elapsedSec = (now - startMs) / 1000;
    const progress = Math.min(1.0, elapsedSec / durSec);

    if (progress < 0.35 && outroState.transition === 'crossfade') {
      draw(timelineTime);
    }

    x.save();
    const m = FM(), iw = W - 2 * m, ih = H - 2 * m, CH = Math.min(70, 24 + m);
    poly(m, m, iw, ih, CH);
    x.clip();

    renderOutroFrame(x, W, H, outroState.image, progress, outroState.effect, {
      transition: outroState.transition,
      transitionDuration: outroState.transitionDuration,
      duration: durSec,
      bgStyle: outroState.bgStyle,
      accentColor: P
    });
    x.restore();

    x.save();
    x.strokeStyle = hexA(P, 0.4);
    x.lineWidth = 3;
    poly(m, m, iw, ih, CH);
    x.stroke();
    x.restore();

    if (progress >= 1.0) {
      setTimeout(() => {
        stopOutroPreview();
      }, 200);
      return;
    }

    previewOutroAnimId = requestAnimationFrame(animLoop);
  }

  previewOutroAnimId = requestAnimationFrame(animLoop);
}

function stopOutroPreview() {
  isPreviewingOutro = false;
  if (previewOutroAnimId) {
    cancelAnimationFrame(previewOutroAnimId);
    previewOutroAnimId = null;
  }
  if ($('btnPreviewOutro')) {
    $('btnPreviewOutro').innerHTML = `<span class="btn-icon">▶️</span> ${curLang === 'ar' ? 'معاينة شاشة النهاية (Preview Outro)' : 'Preview Outro'}`;
    $('btnPreviewOutro').classList.remove('active');
  }
  draw(timelineTime);
}

function applyOutroSettings(settings) {
  if (!settings) return;
  outroState = deserializeOutroConfig(settings);
  if (outroState.imageDataUrl) {
    const im = new Image();
    im.onload = () => {
      outroState.image = im;
      updateOutroUI();
    };
    im.src = outroState.imageDataUrl;
  }
  updateOutroUI();
}

function initOutroUI() {
  const chkEnable = $('chkOutroEnable');
  const group = $('outroControlsGroup');
  const dropCard = $('outroDropCard');
  const fileInput = $('outroImageInput');
  const btnChange = $('btnOutroChangeImg');
  const btnRemove = $('btnOutroRemoveImg');
  const selEffect = $('selOutroEffect');
  const rngDuration = $('rngOutroDuration');
  const lblDuration = $('lblOutroDurationVal');
  const selTransition = $('selOutroTransition');
  const selBgStyle = $('selOutroBgStyle');
  const btnPreview = $('btnPreviewOutro');

  function handleFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      $('msg').textContent = curLang === 'ar' ? 'يرجى اختيار ملف صورة صالح (PNG, JPG, WebP)' : 'Please select a valid image file (PNG, JPG, WebP)';
      return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      const dataUrl = e.target.result;
      const img = new Image();
      img.onload = () => {
        outroState.image = img;
        outroState.imageDataUrl = dataUrl;
        outroState.enabled = true;
        updateOutroUI();
        notifyChange();
        $('msg').textContent = curLang === 'ar' ? 'تم تعيين صورة شاشة النهاية بنجاح! 🎬' : 'Outro image set successfully! 🎬';
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  if (chkEnable) {
    chkEnable.onchange = () => {
      outroState.enabled = chkEnable.checked;
      if (group) group.classList.toggle('is-disabled', !outroState.enabled);
      notifyChange();
    };
  }

  if (dropCard) {
    dropCard.onclick = e => {
      if (e.target.closest('#btnOutroChangeImg') || e.target.closest('#btnOutroRemoveImg')) return;
      if (fileInput) fileInput.click();
    };
    dropCard.ondragover = e => { e.preventDefault(); dropCard.classList.add('drag-over'); };
    dropCard.ondragleave = () => { dropCard.classList.remove('drag-over'); };
    dropCard.ondrop = e => {
      e.preventDefault();
      dropCard.classList.remove('drag-over');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFile(e.dataTransfer.files[0]);
      }
    };
  }

  if (fileInput) {
    fileInput.onchange = () => {
      if (fileInput.files && fileInput.files[0]) {
        handleFile(fileInput.files[0]);
      }
    };
  }

  if (btnChange) {
    btnChange.onclick = e => {
      e.stopPropagation();
      if (fileInput) fileInput.click();
    };
  }

  if (btnRemove) {
    btnRemove.onclick = e => {
      e.stopPropagation();
      outroState.image = null;
      outroState.imageDataUrl = '';
      updateOutroUI();
      notifyChange();
    };
  }

  if (selEffect) {
    selEffect.onchange = () => {
      outroState.effect = selEffect.value;
      notifyChange();
    };
  }

  if (rngDuration) {
    rngDuration.oninput = () => {
      const dur = clampOutroDuration(rngDuration.value);
      outroState.duration = dur;
      if (lblDuration) lblDuration.textContent = `${dur.toFixed(1)}s`;
      notifyChange();
    };
  }

  if (selTransition) {
    selTransition.onchange = () => {
      outroState.transition = selTransition.value;
      notifyChange();
    };
  }

  if (selBgStyle) {
    selBgStyle.onchange = () => {
      outroState.bgStyle = selBgStyle.value;
      notifyChange();
    };
  }

  if (btnPreview) {
    btnPreview.onclick = () => previewOutro();
  }

  updateOutroUI();
}

// photo editor tab
function sendToTemplate(c){img=c;try{mediaDataUrl=c.toDataURL?c.toDataURL('image/webp',0.92):null}catch{mediaDataUrl=null}setMode('image');if($('au').checked)auto();FK.image='contain';fitMedia('contain');notifyChange();$('msg').textContent=curLang==='ar'?'تم إرسال الصورة إلى القالب.':'Image sent to template.'}
ED=initEditor({$,onSend:sendToTemplate,save:saveBlob});
initTemplateVideoExportEvents();
initOutroUI();
['ex','ex2'].forEach(id=>{$(id).onclick=()=>mode==='edit'?ED.exportPNG():mode==='video'?exportVideo():exportImage()});
async function genThumbs(){const src=vd.src;if(!src)return;const v=document.createElement('video');v.muted=true;v.preload='auto';v.src=src;
 await new Promise(r=>{v.onloadeddata=r;v.onerror=r});const d=v.duration;if(!d||!isFinite(d))return;const N=Math.min(40,Math.max(8,Math.ceil(d))),fr=[];
 for(let i=0;i<N;i++){await new Promise(r=>{v.onseeked=r;v.currentTime=Math.min(d-.05,(i+.5)*d/N)});const c=document.createElement('canvas');c.width=64;c.height=36;c.getContext('2d').drawImage(v,0,0,64,36);fr.push(c)}
 if(vd.src===src&&TL)TL.setThumbs(fr)}

// zoom and stage navigation
let currentZoom='fit';
const ZOOM_STEPS=[0.5,0.75,1,1.25,1.5,2];
function applyZoom(z){
  currentZoom=z;
  if(z==='fit'){
    cv.style.maxHeight='72vh';cv.style.maxWidth='100%';cv.style.width='auto';cv.style.height='auto';
    if($('zVal'))$('zVal').textContent='ملاءمة';
  }else{
    const baseH=Math.min(innerHeight*0.72,720);
    cv.style.maxHeight=Math.round(baseH*z)+'px';cv.style.maxWidth='none';cv.style.width='auto';cv.style.height='auto';
    if($('zVal'))$('zVal').textContent=Math.round(z*100)+'%';
  }
}
if($('zFit'))$('zFit').onclick=()=>applyZoom('fit');
if($('z100'))$('z100').onclick=()=>applyZoom(1);
if($('zIn'))$('zIn').onclick=()=>{
  const cur=currentZoom==='fit'?1:currentZoom;
  const next=ZOOM_STEPS.find(s=>s>cur+0.05)||2;
  applyZoom(next);
};
if($('zOut'))$('zOut').onclick=()=>{
  const cur=currentZoom==='fit'?1:currentZoom;
  const prev=[...ZOOM_STEPS].reverse().find(s=>s<cur-0.05)||0.5;
  applyZoom(prev);
};
cv.parentElement.addEventListener('wheel',e=>{
  if(e.ctrlKey){
    e.preventDefault();
    const cur=currentZoom==='fit'?1:currentZoom;
    if(e.deltaY<0){
      const next=ZOOM_STEPS.find(s=>s>cur+0.05)||2;applyZoom(next);
    }else{
      const prev=[...ZOOM_STEPS].reverse().find(s=>s<cur-0.05)||0.5;applyZoom(prev);
    }
  }
},{passive:false});

// pipette eyedropper
if($('pipette')){
  if(typeof window!=='undefined'&&'EyeDropper' in window){
    $('pipette').onclick=async()=>{
      try{
        const dropper=new EyeDropper();
        const res=await dropper.open();
        if(res&&res.sRGBHex){
          $('au').checked=false;
          setAccent(res.sRGBHex);
          $('msg').textContent='تم التقاط اللون: '+res.sRGBHex;
        }
      }catch{/* cancelled */}
    };
  }else{
    $('pipette').style.display='none';
  }
}

// drag & drop onto canvas stage and timeline
async function handleDroppedMediaFiles(filesList, { startTime } = {}) {
  const files = Array.from(filesList || []);
  if (!files.length) return;

  const projectFile = files.find(f => f.name.endsWith('.hood') || (f.name.endsWith('.json') && !f.type.startsWith('image/')));
  if (projectFile) {
    handleProjectFile(projectFile);
    return;
  }

  const vFiles = files.filter(f => f.type.startsWith('video/'));
  const aFiles = files.filter(f => f.type.startsWith('audio/'));
  const iFiles = files.filter(f => f.type.startsWith('image/'));

  if (vFiles.length > 0 || aFiles.length > 0) {
    if (mode !== 'video') setMode('video');
    const batchMode = $('tlBatchMode')?.value || 'sequence';
    const activeMtState = (TL && TL.getState) ? TL.getState() : multitrackState;
    const hasV1Clips = (activeMtState?.tracks?.v1?.clips?.length || 0) > 0;

    let currentVTime = startTime !== undefined ? Number(startTime) : (hasV1Clips ? (activeMtState.duration || 0) : 0);
    if (!vd.src && vFiles.length > 0) {
      vd.src = URL.createObjectURL(vFiles[0]);
    }

    if (TL && TL.addClipDirect) {
      for (const vf of vFiles) {
        const curState = (TL && TL.getState) ? TL.getState() : activeMtState;
        const curHasV1 = (curState?.tracks?.v1?.clips?.length || 0) > 0;
        const { trackId: targetVTrack } = getOrCreateAvailableTrack(curState, 'video', {
          preferNewTrack: (batchMode === 'stack' && curHasV1)
        });

        const newClip = await TL.addClipDirect(targetVTrack, vf, {
          startTime: currentVTime,
          createLinkedAudio: true
        });
        if (batchMode === 'sequence' && newClip) {
          currentVTime += (newClip.duration || 5);
        }
      }

      let currentATime = startTime !== undefined ? Number(startTime) : 0;
      for (const af of aFiles) {
        const curState = (TL && TL.getState) ? TL.getState() : activeMtState;
        const curHasA1 = (curState?.tracks?.a1?.clips?.length || 0) > 0;
        const { trackId: targetATrack } = getOrCreateAvailableTrack(curState, 'audio', {
          preferNewTrack: (batchMode === 'stack' && curHasA1)
        });

        const newClip = await TL.addClipDirect(targetATrack, af, { startTime: currentATime });
        if (batchMode === 'sequence' && newClip) {
          currentATime += (newClip.duration || 5);
        }
      }
    }
    notifyChange();
  } else if (iFiles.length > 0) {
    const reader = new FileReader();
    reader.onload = () => {
      mediaDataUrl = reader.result;
      const i = new Image();
      i.onload = () => { img = i; if ($('au').checked) auto(); FK.image = 'contain'; fitMedia('contain'); notifyChange(); };
      i.src = mediaDataUrl;
    };
    reader.readAsDataURL(iFiles[0]);
    if (mode !== 'image') setMode('image');
  }
}

const dropBox = $('dropArea') || cv.parentElement;
if (dropBox) {
  ['dragenter', 'dragover'].forEach(n => dropBox.addEventListener(n, e => { e.preventDefault(); dropBox.classList.add('drag-over'); }));
  ['dragleave', 'drop'].forEach(n => dropBox.addEventListener(n, e => { e.preventDefault(); dropBox.classList.remove('drag-over'); }));
  dropBox.addEventListener('drop', async e => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer && e.dataTransfer.files || []);
    await handleDroppedMediaFiles(files);
  });
}

const tlCard = $('tlc');
if (tlCard) {
  ['dragenter', 'dragover'].forEach(n => tlCard.addEventListener(n, e => { e.preventDefault(); tlCard.classList.add('drag-over'); }));
  ['dragleave', 'drop'].forEach(n => tlCard.addEventListener(n, e => { e.preventDefault(); tlCard.classList.remove('drag-over'); }));
  tlCard.addEventListener('drop', async e => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer && e.dataTransfer.files || []);
    await handleDroppedMediaFiles(files, { startTime: vd.currentTime || 0 });
  });
}

// shortcuts modal and keyboard listeners
if($('btnHelp'))$('btnHelp').onclick=()=>{if($('dlgHelp'))$('dlgHelp').showModal()};
if($('closeHelp'))$('closeHelp').onclick=()=>{if($('dlgHelp'))$('dlgHelp').close()};
if($('dlgHelp'))$('dlgHelp').addEventListener('click',e=>{if(e.target===$('dlgHelp'))$('dlgHelp').close()});
addEventListener('keydown',e=>{
  const tag=(e.target&&e.target.tagName)||'';
  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return;
  if(e.key==='?'||(e.key==='/'&&e.shiftKey)){
    e.preventDefault();const dlg=$('dlgHelp');if(dlg){dlg.open?dlg.close():dlg.showModal()}
  }else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='c'&&mode==='image'){
    e.preventDefault();copyImageToClipboard();
  }else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){
    e.preventDefault();$('ex').click();
  }else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='p'){
    e.preventDefault();openPublishDialog();
  }else if((e.ctrlKey||e.metaKey)&&e.altKey&&e.key.toLowerCase()==='t'){
    e.preventDefault();addNewProjectTab();
  }else if((e.ctrlKey||e.metaKey)&&e.altKey&&e.key.toLowerCase()==='w'){
    e.preventDefault();if(projectTabsState)closeProjectTab(projectTabsState.activeTabId);
  }else if((e.ctrlKey||e.metaKey)&&e.altKey&&e.key.toLowerCase()==='d'){
    e.preventDefault();if(projectTabsState)duplicateProjectTab(projectTabsState.activeTabId);
  }else if((e.ctrlKey||e.metaKey||e.altKey)&&e.key==='1'){
    e.preventDefault();setMode('image');
  }else if((e.ctrlKey||e.metaKey||e.altKey)&&e.key==='2'){
    e.preventDefault();setMode('video');
  }else if((e.ctrlKey||e.metaKey||e.altKey)&&e.key==='3'){
    e.preventDefault();setMode('edit');
  }
});

// hook inputs for auto-saving
['nm','tg','hd','sr'].forEach(k=>$(k).addEventListener('input',notifyChange));
['p_pc','p_ps','p_xb','p_sw'].forEach(k=>$(k).addEventListener('change',notifyChange));
['bl','tf','lk','sf'].forEach(k=>$(k).addEventListener('change',notifyChange));

if($('nm')){
  $('nm').addEventListener('input', () => {
    if(projectTabsState){
      const activeTab = getActiveTab(projectTabsState);
      const newNm = $('nm').value.trim();
      if(activeTab && newNm && activeTab.title !== newNm){
        activeTab.title = newNm;
        if(activeTab.bundle?.metadata) activeTab.bundle.metadata.title = newNm;
        renderWorkspaceTabs();
      }
    }
  });
}

// restore saved settings
async function applyLoadedProjectSettings(s){
  if(!s)return;
  if(s.lang)await setLanguage(s.lang, false);
  if(s.nm)$('nm').value=s.nm;
  if(s.tg)$('tg').value=s.tg;
  if(s.hd)$('hd').value=s.hd;
  if(s.sr)$('sr').value=s.sr;
  if(s.cc)setAccent(s.cc);
  if(s.w && s.h){
    setCanvasDimensions(+s.w, +s.h, s.fm, false);
  } else if(s.fm){
    const parsed = parseDimensionValue(s.fm, 1080, 1350);
    setCanvasDimensions(parsed.width, parsed.height, parsed.presetId, false);
  }
  if(s.videoExportFormat){
    if($('vExFmt')) $('vExFmt').value = s.videoExportFormat;
    if($('vSidebarFmt')) $('vSidebarFmt').value = s.videoExportFormat;
  }
  if(s.bw)$('bw').value=s.bw;
  if(s.bl!=null)$('bl').checked=s.bl;
  if(s.tf!=null)$('tf').checked=s.tf;
  if(s.lk!=null)$('lk').checked=s.lk;
  if(s.sf!=null)$('sf').checked=s.sf;
  if(s.platforms){
    ['pc','ps','xb','sw'].forEach(k=>{if(s.platforms[k]!=null)$('p_'+k).checked=s.platforms[k]});
  }
  if(Array.isArray(s.ord)&&s.ord.length===PL.length)ord=s.ord.slice();
  if(s.style){
    if(s.style.hc)$('hc').value=s.style.hc;
    if(s.style.dc)$('dc').value=s.style.dc;
    if(s.style.bc)$('bc').value=s.style.bc;
    if(s.style.bo)$('bo').value=s.style.bo;
    if(s.style.go!=null&&$('go')){
      const gv = Math.round(Number(s.style.go) > 1 ? Number(s.style.go) : Number(s.style.go) * 100);
      $('go').value = gv;
      if($('goVal')) $('goVal').textContent = `${gv}%`;
    }
    if(s.style.hs)$('hs').value=s.style.hs;
    if(s.style.hf!=null)$('hf').checked=s.style.hf;
    if(s.style.hl)$('hl').value=s.style.hl;
    if(s.style.ff)$('ff').value=s.style.ff;
    if(Array.isArray(s.style.sl))ST.sl=s.style.sl.slice();
    stup();
  }
  if(Array.isArray(s.segs)&&s.segs.length>0){
    segs=s.segs.map(seg=>({t:seg.t||0,h:seg.h||'',d:seg.d||''}));
  }
  if(s.arrangement){
    applyArrangementSettings(s.arrangement);
  }
  if(s.mediaTransform){
    if(s.mediaTransform.scx!=null)$('scx').value=s.mediaTransform.scx;
    if(s.mediaTransform.scy!=null)$('scy').value=s.mediaTransform.scy;
    if(s.mediaTransform.px!=null)$('px').value=s.mediaTransform.px;
    if(s.mediaTransform.py!=null)$('py').value=s.mediaTransform.py;
    if(s.mediaTransform.fit)FK[mode]=s.mediaTransform.fit;
  } else {
    if($('scx')) $('scx').value = 1;
    if($('scy')) $('scy').value = 1;
    if($('px')) $('px').value = 0;
    if($('py')) $('py').value = 0;
    FK[mode] = 'contain';
  }
  if(s.timelineState){
    multitrackState = deserializeTimelineState(s.timelineState);
    if(TL) TL.setState(multitrackState);
    Object.values(multitrackState.tracks).forEach(trk => {
      (trk.clips || []).forEach(c => {
        if(c.trackId === 'v1'){
          c.videoElement = vd;
        } else if(c.trackId === 'v2' && (c.dataUrl || c.src)){
          const v = document.createElement('video');
          v.preload = 'auto';
          v.src = c.dataUrl || c.src;
          c.videoElement = v;
          if(AC) audioMixer.attachTrackSource(c.id, v, 'v2');
        } else if(c.trackId.startsWith('a') && (c.dataUrl || c.src)){
          const a = document.createElement('audio');
          a.preload = 'auto';
          a.src = c.dataUrl || c.src;
          c.audioElement = a;
          if(AC) audioMixer.attachTrackSource(c.id, a, c.trackId);
        }
      });
    });
  }
  if(s.templateElements){
    templateElementsState = deserializeTemplateElements(s.templateElements);
    selectedTemplateElementIds = new Set(['brand']);
    selectedTemplateElementId = 'brand';
    syncTemplateInspectorUI();
  } else {
    templateElementsState = resetAllTemplateElements();
    selectedTemplateElementIds = new Set(['brand']);
    selectedTemplateElementId = 'brand';
    syncTemplateInspectorUI();
  }
  if(s.outro){
    applyOutroSettings(s.outro);
  }
  rs();
  refit();
  if(TL)TL.render();
}

function applyArrangementSettings(a){
  if(!a) return;
  if(a.layout){
    arrState.layout = a.layout;
    if($('arrLayout')) $('arrLayout').value = a.layout;
  }
  if(a.density){
    arrState.density = a.density;
    if($('arrDensity')) $('arrDensity').value = a.density;
    if($('arrCustomRow')) $('arrCustomRow').style.display = a.density === 'custom' ? 'block' : 'none';
  }
  if(a.cardHeight != null){
    arrState.cardHeight = +a.cardHeight;
    if($('arrCardHeight')) $('arrCardHeight').value = a.cardHeight;
    if($('arrCardHeightVal')) $('arrCardHeightVal').textContent = a.cardHeight;
  }
  if(a.align){
    arrState.align = a.align;
    if($('arrAlignRow')){
      $('arrAlignRow').querySelectorAll('button').forEach(b => {
        b.classList.toggle('on', b.dataset.align === a.align);
      });
    }
  }
  if(a.yOffset != null){
    arrState.yOffset = +a.yOffset;
    if($('arrYOffset')) $('arrYOffset').value = a.yOffset;
    if($('arrYOffsetVal')) $('arrYOffsetVal').textContent = a.yOffset;
  }
  if(a.gap != null){
    arrState.gap = +a.gap;
    if($('arrGap')) $('arrGap').value = a.gap;
    if($('arrGapVal')) $('arrGapVal').textContent = a.gap;
  }
}

async function restoreSavedDraft(){
  // Load multi-project tabs state or migrate legacy single-project draft
  projectTabsState = loadTabsState();
  if(!projectTabsState || !Array.isArray(projectTabsState.tabs) || projectTabsState.tabs.length === 0){
    const s = loadSettings();
    projectTabsState = initTabsState(s, mediaDataUrl, logoDataUrl);
    saveTabsState(projectTabsState);
  }

  const activeTab = getActiveTab(projectTabsState);
  if(activeTab && activeTab.bundle){
    await applyLoadedProjectPackage(activeTab.bundle);
  } else {
    const s = loadSettings();
    if(s) await applyLoadedProjectSettings(s);
    else setLanguage(curLang, false);
  }

  renderWorkspaceTabs();
}
restoreSavedDraft();

// reset draft button
if($('rstDraft')){
  $('rstDraft').onclick=()=>{
    clearSettings();
    clearTabsState();
    $('msg').textContent='تم تفريغ المسودة ومسح التبويبات. جاري إعادة التعيين…';
    setTimeout(()=>window.location.reload(),600);
  };
}

// ==========================================
// AI Gaming News Journalist Modal
// ==========================================
let currentAiImageFile = null;
let currentAiImageObj = null;
let currentAiResult = null;
let activeAiLang = 'ar';
let openRouterFreeModels = CURATED_FREE_MODELS;
let activeModelFilter = 'all';
let currentModelSearch = '';

function renderOpenRouterModelOptions(){
  const select = $('aiOpenRouterModel');
  if(!select) return;
  const filtered = filterAndRankFreeModels(openRouterFreeModels, {
    visionOnly: activeModelFilter === 'vision',
    searchQuery: currentModelSearch
  }).filter(m => activeModelFilter === 'text' ? !m.isVision : true);

  const currentVal = select.value;
  select.innerHTML = '';
  filtered.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = `${m.name} [${m.isFree ? 'مجاني 100%' : ''}${m.isVision ? ' • رؤية 👁️' : ' • نص 💬'}]`;
    opt.title = `${m.description || ''} (Context: ${m.context_length || 'N/A'})`;
    select.appendChild(opt);
  });

  if(currentVal && Array.from(select.options).some(o => o.value === currentVal)){
    select.value = currentVal;
  }

  const countBadge = $('aiModelCountBadge');
  if(countBadge){
    countBadge.textContent = `${filtered.length} نماذج مجانية متاحة`;
  }
}

async function refreshOpenRouterModelsList(force = false){
  const refreshBtn = $('btnRefreshOpenRouterModels');
  if(refreshBtn) refreshBtn.textContent = '⏳...';
  try {
    const list = await fetchOpenRouterModels({ forceRefresh: force });
    if(Array.isArray(list) && list.length > 0){
      openRouterFreeModels = list;
    }
    renderOpenRouterModelOptions();
  } catch {
    openRouterFreeModels = CURATED_FREE_MODELS;
    renderOpenRouterModelOptions();
  } finally {
    if(refreshBtn) refreshBtn.textContent = '🔄 تحديث';
  }
}

// 14 Studio Tools Context Adapter
const studioContext = {
  setAspectRatio({ ratio }){
    const r = String(ratio);
    if($('fm')) $('fm').value = r;
    H = Number(r);
    rs();
    redraw();
    notifyChange();
    return { ratio: r };
  },
  setLanguage({ language }){
    setLanguage(language, true);
    return { language };
  },
  setAccentColor({ color }){
    setAccent(color);
    return { color };
  },
  setContent({ headline, details, tag, name }){
    if(headline !== undefined && segs.length > 0){
      segs[0].h = headline;
    }
    if(details !== undefined && segs.length > 0){
      segs[0].d = details;
    }
    if(tag !== undefined && $('tg')){
      $('tg').value = tag;
    }
    if(name !== undefined && $('nm')){
      $('nm').value = name;
    }
    rs();
    redraw();
    notifyChange();
    return { headline, details, tag, name };
  },
  setMediaFit({ fit }){
    fitMedia(fit);
    return { fit };
  },
  setVideoPreset({ preset }){
    if($('vPreset')){
      $('vPreset').value = preset;
      $('vPreset').dispatchEvent(new Event('change'));
    }
    return { preset };
  },
  setSubtitleMotion({ style }){
    if($('animStyle')){
      $('animStyle').value = style;
      $('animStyle').dispatchEvent(new Event('change'));
    }
    return { style };
  },
  triggerAutoEnhance(){
    if($('edEnhance')){
      $('edEnhance').click();
      return { triggered: true };
    }
    return { triggered: false };
  },
  triggerObjectDetection(){
    if($('edDetect')){
      $('tabEd')?.click();
      $('edDetect').click();
      return { triggered: true };
    }
    return { triggered: false };
  },
  setSelectionTool({ tool }){
    $('tabEd')?.click();
    const toolMap = {
      rect: 'rect',
      ellipse: 'ellipse',
      lasso: 'lasso',
      polygon: 'polygon',
      wand: 'wand',
      'sam-box': 'box-sam',
    };
    const target = toolMap[tool] || tool;
    const btn = document.querySelector(`.ed-tool-btn[data-tool="${target}"]`);
    if(btn) btn.click();
    return { tool: target };
  },
  triggerInpaint(){
    if($('edMagicErase')){
      $('tabEd')?.click();
      $('edMagicErase').click();
      return { triggered: true };
    }
    return { triggered: false };
  },
  exportRetina({ scale = 2, format = 'png' }){
    if($('exRes')) $('exRes').value = String(scale);
    if($('exFmt')) $('exFmt').value = format;
    if($('ex')) $('ex').click();
    return { scale, format };
  },
  quickPublish({ platform }){
    openPublishDialog();
    const btnMap = {
      twitter: 'btnPubTwitter',
      instagram: 'btnPubInstagram',
      facebook: 'btnPubFacebook',
      whatsapp: 'btnPubWhatsapp',
      telegram: 'btnPubTelegram',
    };
    const btnId = btnMap[platform];
    if(btnId && $(btnId)){
      $(btnId).click();
    }
    return { platform };
  },
  saveProject({ fileName }){
    if(fileName && $('nm')){
      $('nm').value = fileName;
    }
    if($('btnSaveProj')) $('btnSaveProj').click();
    return { fileName };
  },
};

function renderProposedActions(tools = []){
  const container = $('aiActionsContainer');
  const list = $('aiActionsList');
  const countBadge = $('aiActionsCount');
  if(!container || !list) return;

  if(!tools || tools.length === 0){
    container.style.display = 'none';
    list.innerHTML = '';
    return;
  }

  container.style.display = 'flex';
  if(countBadge) countBadge.textContent = `${tools.length} إجراءات مقترحة`;
  list.innerHTML = '';

  tools.forEach((item, index) => {
    const reg = STUDIO_TOOLS_REGISTRY[item.tool];
    const desc = reg?.description || item.tool;
    const card = document.createElement('div');
    card.className = 'ai-action-card';
    card.id = `aiActionCard_${index}`;

    const paramStrings = Object.entries(item.params || {})
      .map(([k, v]) => `<span class="ai-action-param-pill">${k}: ${v}</span>`)
      .join(' ');

    card.innerHTML = `
      <div class="ai-action-card-left">
        <span class="ai-action-tool-badge">${item.tool}</span>
        <span class="ai-action-desc">${desc}</span>
        ${paramStrings}
      </div>
      <div class="ai-action-card-right">
        <button type="button" class="sm pri ai-action-btn-exec" data-idx="${index}">تنفيذ ⚡</button>
      </div>
    `;

    const execBtn = card.querySelector('.ai-action-btn-exec');
    if(execBtn){
      execBtn.addEventListener('click', async () => {
        const res = await executeStudioAction(item.tool, item.params, studioContext);
        if(res.success){
          card.classList.add('executed');
          execBtn.disabled = true;
          execBtn.textContent = '✅ تم';
          $('msg').textContent = `تم تنفيذ: ${desc} ✨`;
        } else {
          $('msg').textContent = `فشل الإجراء: ${res.message}`;
        }
      });
    }

    list.appendChild(card);
  });
}

function updateAiProviderRows(p){
  const isGemini = p === 'gemini';
  if($('aiGeminiRow')) $('aiGeminiRow').style.display = isGemini ? 'block' : 'none';
  if($('aiOpenRouterRow')) $('aiOpenRouterRow').style.display = isGemini ? 'none' : 'block';
  if($('aiOpenRouterModelRow')) $('aiOpenRouterModelRow').style.display = isGemini ? 'none' : 'block';
}

function syncAiConfigInputs(){
  const cfg = getAiConfig();
  if($('aiProvider')) $('aiProvider').value = cfg.provider || 'gemini';
  if($('aiGeminiKey')) $('aiGeminiKey').value = cfg.geminiKey || '';
  if($('aiGeminiModel')) $('aiGeminiModel').value = cfg.geminiModel || 'gemini-2.5-flash';
  if($('aiOpenRouterKey')) $('aiOpenRouterKey').value = cfg.openrouterKey || '';

  const orModel = cfg.openrouterModel || 'google/gemini-2.0-flash-exp:free';
  const knownFree = openRouterFreeModels.some(m => m.id === orModel);
  if($('aiCustomModelToggle') && $('aiCustomModelInput') && $('aiCustomModelWrap')){
    if(!knownFree && orModel && orModel !== 'google/gemini-2.0-flash-exp:free'){
      $('aiCustomModelToggle').checked = true;
      $('aiCustomModelInput').value = orModel;
      $('aiCustomModelWrap').style.display = 'block';
    } else {
      $('aiCustomModelToggle').checked = false;
      $('aiCustomModelWrap').style.display = 'none';
    }
  }

  if($('aiOpenRouterModel') && knownFree){
    $('aiOpenRouterModel').value = orModel;
  }
  updateAiProviderRows(cfg.provider || 'gemini');
  renderOpenRouterModelOptions();
}

if($('aiProvider')){
  $('aiProvider').addEventListener('change', e => {
    updateAiProviderRows(e.target.value);
  });
}

if($('aiCustomModelToggle')){
  $('aiCustomModelToggle').addEventListener('change', e => {
    if($('aiCustomModelWrap')){
      $('aiCustomModelWrap').style.display = e.target.checked ? 'block' : 'none';
      if(e.target.checked && $('aiCustomModelInput')){
        $('aiCustomModelInput').focus();
      }
    }
  });
}

if($('btnToggleGeminiKey')){
  $('btnToggleGeminiKey').addEventListener('click', () => {
    const input = $('aiGeminiKey');
    input.type = input.type === 'password' ? 'text' : 'password';
  });
}
if($('btnToggleOpenRouterKey')){
  $('btnToggleOpenRouterKey').addEventListener('click', () => {
    const input = $('aiOpenRouterKey');
    input.type = input.type === 'password' ? 'text' : 'password';
  });
}

if($('btnSaveAiConfig')){
  $('btnSaveAiConfig').addEventListener('click', () => {
    const isCustom = $('aiCustomModelToggle')?.checked;
    const customVal = $('aiCustomModelInput')?.value.trim();
    const openrouterModel = (isCustom && customVal)
      ? customVal
      : ($('aiOpenRouterModel') ? $('aiOpenRouterModel').value : 'google/gemini-2.0-flash-exp:free');

    saveAiConfig({
      provider: $('aiProvider').value,
      geminiKey: $('aiGeminiKey').value.trim(),
      geminiModel: $('aiGeminiModel') ? $('aiGeminiModel').value : 'gemini-2.5-flash',
      openrouterKey: $('aiOpenRouterKey').value.trim(),
      openrouterModel
    });
    $('msg').textContent = 'تم حفظ إعدادات ومفاتيح الذكاء الاصطناعي بنجاح! 💾';
  });
}

const dlgAi = $('dlgAiAgent');
if($('btnAiAgent') && dlgAi){
  $('btnAiAgent').addEventListener('click', () => {
    syncAiConfigInputs();
    refreshOpenRouterModelsList(false);
    dlgAi.showModal();
  });
}
if($('closeAiAgent') && dlgAi){
  $('closeAiAgent').addEventListener('click', () => dlgAi.close());
}

// OpenRouter Model Explorer Controls
if($('aiModelSearch')){
  $('aiModelSearch').addEventListener('input', e => {
    currentModelSearch = e.target.value;
    renderOpenRouterModelOptions();
  });
}

if($('aiModelFilterPills')){
  $('aiModelFilterPills').addEventListener('click', e => {
    const btn = e.target.closest('.ai-filter-pill');
    if(btn && btn.dataset.filter){
      $('aiModelFilterPills').querySelectorAll('.ai-filter-pill').forEach(b => b.classList.remove('on'));
      btn.classList.add('on');
      activeModelFilter = btn.dataset.filter;
      renderOpenRouterModelOptions();
    }
  });
}

if($('btnRefreshOpenRouterModels')){
  $('btnRefreshOpenRouterModels').addEventListener('click', () => {
    refreshOpenRouterModelsList(true);
  });
}

// Copilot Quick Chips
if($('aiQuickChips')){
  $('aiQuickChips').addEventListener('click', e => {
    const btn = e.target.closest('.ai-chip-btn');
    if(btn && btn.dataset.prompt){
      const promptEl = $('aiCopilotPrompt');
      if(promptEl){
        promptEl.value = btn.dataset.prompt;
        promptEl.focus();
      }
    }
  });
}

// Execute All Proposed Actions
if($('btnExecuteAllActions')){
  $('btnExecuteAllActions').addEventListener('click', async () => {
    if(!currentAiResult?.tools || currentAiResult.tools.length === 0) return;
    let executedCount = 0;
    for(let index = 0; index < currentAiResult.tools.length; index++){
      const item = currentAiResult.tools[index];
      const res = await executeStudioAction(item.tool, item.params, studioContext);
      if(res.success){
        executedCount++;
        const card = $(`aiActionCard_${index}`);
        if(card){
          card.classList.add('executed');
          const btn = card.querySelector('.ai-action-btn-exec');
          if(btn){
            btn.disabled = true;
            btn.textContent = '✅ تم';
          }
        }
      }
    }
    $('msg').textContent = `تم تنفيذ ${executedCount} من إجراءات الاستوديو بنجاح! ⚡`;
  });
}

function setAiImage(file){
  if(!file) return;
  currentAiImageFile = file;
  const url = URL.createObjectURL(file);
  const tempImg = new Image();
  tempImg.onload = () => {
    currentAiImageObj = tempImg;
    if($('aiThumb')) $('aiThumb').src = url;
    if($('aiThumbWrap')) $('aiThumbWrap').style.display = 'flex';
    if($('aiDropPrompt')) $('aiDropPrompt').style.display = 'none';
    if($('aiStatus')) $('aiStatus').textContent = 'تم تحميل الصورة (' + file.name + ') — جاهز للتحليل 🚀';
  };
  tempImg.src = url;
}

if($('aiDropzone')){
  const dz = $('aiDropzone');
  dz.addEventListener('click', e => {
    if(e.target.id === 'btnRemoveAiThumb') return;
    if($('aiFile')) $('aiFile').click();
  });
  dz.addEventListener('dragover', e => {
    e.preventDefault();
    dz.classList.add('drag-over');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
  dz.addEventListener('drop', e => {
    e.preventDefault();
    dz.classList.remove('drag-over');
    if(e.dataTransfer.files && e.dataTransfer.files[0]){
      setAiImage(e.dataTransfer.files[0]);
    }
  });
}

if($('aiFile')){
  $('aiFile').addEventListener('change', e => {
    if(e.target.files && e.target.files[0]){
      setAiImage(e.target.files[0]);
    }
  });
}

if($('btnRemoveAiThumb')){
  $('btnRemoveAiThumb').addEventListener('click', e => {
    e.stopPropagation();
    currentAiImageFile = null;
    currentAiImageObj = null;
    if($('aiThumb')) $('aiThumb').src = '';
    if($('aiThumbWrap')) $('aiThumbWrap').style.display = 'none';
    if($('aiDropPrompt')) $('aiDropPrompt').style.display = 'block';
    if($('aiFile')) $('aiFile').value = '';
    if($('aiStatus')) $('aiStatus').textContent = 'جاهز لتحليل لقطة اللعبة';
  });
}

if(dlgAi){
  dlgAi.addEventListener('paste', e => {
    const items = (e.clipboardData || e.originalEvent?.clipboardData)?.items;
    if(!items) return;
    for(const item of items){
      if(item.type.indexOf('image') === 0){
        const blob = item.getAsFile();
        if(blob){
          setAiImage(blob);
          e.preventDefault();
          break;
        }
      }
    }
  });
}

function renderAiLanguagePreview(langId){
  activeAiLang = langId;
  if($('aiLangTabs')){
    $('aiLangTabs').querySelectorAll('.ai-lang-tab').forEach(b => {
      b.classList.toggle('on', b.dataset.lang === activeAiLang);
    });
  }
  if(!currentAiResult || !currentAiResult.translations) return;
  const trans = currentAiResult.translations[activeAiLang] || currentAiResult.translations.ar || { h: '', d: '' };
  if($('aiPrevHeadline')){
    const hText = trans.h || '';
    const safeH = hText.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const formattedH = safeH.replace(/\*(.*?)\*/g, '<span style="color:' + (currentAiResult.suggestedAccent || '#7c6fff') + ';font-weight:900">$1</span>');
    $('aiPrevHeadline').innerHTML = formattedH;
  }
  if($('aiPrevDetail')){
    const dText = (trans.d || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    $('aiPrevDetail').innerHTML = dText.replace(/\n/g, '<br>');
  }
}

if($('aiLangTabs')){
  $('aiLangTabs').addEventListener('click', e => {
    const btn = e.target.closest('.ai-lang-tab');
    if(btn && btn.dataset.lang){
      renderAiLanguagePreview(btn.dataset.lang);
    }
  });
}

if($('btnRunAi')){
  $('btnRunAi').addEventListener('click', async () => {
    const statusEl = $('aiStatus');
    const userPrompt = $('aiCopilotPrompt') ? $('aiCopilotPrompt').value.trim() : '';

    if(!currentAiImageFile && !userPrompt){
      if(statusEl) statusEl.textContent = 'يرجى إدخال أمر للمساعد أو اختيار صورة لعبة للتحليل أولاً.';
      $('msg').textContent = 'يرجى إدخال أمر للمساعد أو اختيار صورة لعبة للتحليل أولاً.';
      return;
    }
    const cfg = getAiConfig();
    const provider = $('aiProvider').value;
    const hasKey = provider === 'gemini' ? !!(cfg.geminiKey || import.meta.env?.VITE_GEMINI_API_KEY) : !!(cfg.openrouterKey || import.meta.env?.VITE_OPENROUTER_API_KEY);
    if(!hasKey){
      if($('aiConfigDetails')) $('aiConfigDetails').open = true;
      const keyNotice = `يرجى إدخال مفتاح API لمزود ${provider === 'gemini' ? 'Google Gemini' : 'OpenRouter'} أولاً وحفظه.`;
      if(statusEl) statusEl.textContent = keyNotice;
      $('msg').textContent = keyNotice;
      return;
    }

    const runBtn = $('btnRunAi');
    runBtn.disabled = true;
    statusEl.textContent = '⏳ جاري تنفيذ أمر المساعد وصياغة الخبر بـ 6 لغات...';
    try {
      let chosenModel;
      if (provider === 'gemini') {
        chosenModel = $('aiGeminiModel') ? $('aiGeminiModel').value : (cfg.geminiModel || 'gemini-2.5-flash');
      } else {
        const isCustom = $('aiCustomModelToggle')?.checked;
        const customVal = $('aiCustomModelInput')?.value.trim();
        if (isCustom && customVal) {
          chosenModel = customVal;
        } else {
          chosenModel = $('aiOpenRouterModel') ? $('aiOpenRouterModel').value : (cfg.openrouterModel || 'google/gemini-2.0-flash-exp:free');
        }
      }

      const res = await analyzeGamingNewsImage(currentAiImageFile || null, {
        provider,
        userPrompt,
        model: chosenModel,
        openrouterModel: chosenModel
      });
      currentAiResult = res;

      if($('aiGameName')) $('aiGameName').textContent = res.game || 'غير محدد';
      if($('aiCategoryBadge')) $('aiCategoryBadge').textContent = res.category || 'عاجل';
      if($('aiAccentChip')){
        $('aiAccentChip').style.background = res.suggestedAccent || '#7c6fff';
        $('aiAccentChip').title = res.suggestedAccent || '#7c6fff';
      }
      if($('aiAccentHex')) $('aiAccentHex').textContent = res.suggestedAccent || '#7c6fff';
      if($('aiSocialCaption')) $('aiSocialCaption').value = res.socialCaption || '';

      renderAiLanguagePreview(curLang in res.translations ? curLang : 'ar');

      // Proposed Studio Actions Tray
      if(res.tools && res.tools.length > 0){
        renderProposedActions(res.tools);
        if($('aiAutoExecToggle')?.checked && $('btnExecuteAllActions')){
          $('btnExecuteAllActions').click();
        }
      } else {
        renderProposedActions([]);
      }

      if($('aiResults')) $('aiResults').style.display = 'block';
      statusEl.textContent = '✅ اكتمل تنفيذ الأمر والصياغة بنجاح!';
    } catch(err) {
      statusEl.textContent = '❌ فشل التحليل: ' + (err.message || err);
      $('msg').textContent = 'حدث خطأ أثناء الاتصال بالذكاء الاصطناعي: ' + (err.message || err);
    } finally {
      runBtn.disabled = false;
    }
  });
}

if($('btnApplyAccent')){
  $('btnApplyAccent').addEventListener('click', () => {
    if(currentAiResult && currentAiResult.suggestedAccent){
      setAccent(currentAiResult.suggestedAccent);
      $('msg').textContent = 'تم تطبيق لون الخبر (' + currentAiResult.suggestedAccent + ') بنجاح! 🎨';
    }
  });
}

if($('btnCopyCaption')){
  $('btnCopyCaption').addEventListener('click', async () => {
    const cap = $('aiSocialCaption') ? $('aiSocialCaption').value : '';
    if(!cap) return;
    try {
      await navigator.clipboard.writeText(cap);
      const prev = $('btnCopyCaption').textContent;
      $('btnCopyCaption').textContent = '✅ تم النسخ!';
      setTimeout(() => { if($('btnCopyCaption')) $('btnCopyCaption').textContent = prev; }, 1800);
    } catch {
      $('msg').textContent = 'تعذر نسخ النص تلقائياً.';
    }
  });
}

if($('btnApplyAiToCanvas')){
  $('btnApplyAiToCanvas').addEventListener('click', () => {
    if(!currentAiResult) return;
    const trans = (currentAiResult.translations && currentAiResult.translations[activeAiLang]) || currentAiResult.translations?.ar;
    if(!trans) return;

    setLanguage(activeAiLang, true);
    if(segs.length > 0){
      segs[0].h = trans.h;
      segs[0].d = trans.d;
    }
    if(currentAiResult.tags && currentAiResult.tags[activeAiLang]){
      $('tg').value = currentAiResult.tags[activeAiLang];
    }
    if(currentAiResult.suggestedAccent){
      setAccent(currentAiResult.suggestedAccent);
    }

    if(currentAiImageObj){
      img = currentAiImageObj;
      setMode('image');
      FK.image = 'contain';
      fitMedia('contain');
    }

    rs();
    redraw();
    notifyChange();
    if(dlgAi) dlgAi.close();
    $('msg').textContent = `تم تطبيق الخبر باللغة (${activeAiLang}) وتحديث الاستوديو فوراً! ✨`;
  });
}

// ==========================================
// Social Media Publishing Hub
// ==========================================
const dlgPub = $('dlgPublish');
let activeMockupPlatform = 'x';

function getCaptionPayload(platform = 'general') {
  const hText = (segs[0]?.h || '').replace(/\*/g, '').trim();
  const dText = (segs[0]?.d || '').trim();
  const tagText = $('tg')?.value?.trim() || 'عاجل';
  const gameText = $('nm')?.value?.trim() || '';
  return {
    headline: hText,
    details: dText,
    tag: tagText,
    game: gameText,
    platform
  };
}

function generateCurrentPostCaption() {
  return formatPlatformCaption(getCaptionPayload('general'));
}

function updateCharCounter(text) {
  const counterEl = $('pubCharCounter');
  const twBadge = $('pubTwLimitBadge');
  const twFill = $('pubTwMeterFill');
  const len = text.length;

  if (counterEl) {
    counterEl.textContent = `${len} / 280 حرف`;
    counterEl.classList.toggle('limit-warn', len > 240 && len <= 280);
    counterEl.classList.toggle('limit-exceeded', len > 280);
  }

  if (twBadge) {
    twBadge.textContent = `${len} / 280`;
    twBadge.classList.toggle('warn', len > 240 && len <= 280);
    twBadge.classList.toggle('exceeded', len > 280);
  }

  if (twFill) {
    const pct = Math.min(100, Math.round((len / 280) * 100));
    twFill.style.width = `${pct}%`;
    twFill.classList.toggle('warn', len > 240 && len <= 280);
    twFill.classList.toggle('exceeded', len > 280);
  }
}

function syncHashtagChips(text = '') {
  const bank = $('pubHashtagsBank');
  if (!bank) return;
  const chips = bank.querySelectorAll('.hashtag-chip');
  chips.forEach(chip => {
    const tag = chip.dataset.tag;
    if (tag) {
      chip.classList.toggle('active', text.includes(tag));
    }
  });
}

function updateLivePreview() {
  const capInput = $('pubCaptionText');
  const bodyEl = $('pubMockupBody');
  const imgEl = $('pubPreviewImg');
  const frameEl = $('pubMockupFrame');
  const authorEl = $('pubMockupAuthor');
  const handleEl = $('pubMockupHandle');
  const avatarEl = $('pubMockupAvatar');
  const text = capInput ? capInput.value : '';

  if (bodyEl) {
    const safeText = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const withTags = safeText.replace(/(#[\p{L}\p{N}_]+)/gu, '<span class="mockup-tag">$1</span>');
    bodyEl.innerHTML = withTags || '<span style="color:var(--mu);font-style:italic">اكتب نص المنشور لمعاينته هنا…</span>';
  }

  if (imgEl && cv) {
    try {
      imgEl.src = cv.toDataURL('image/png');
    } catch {
      /* ignore tainted canvas */
    }
  }

  const brandName = $('nm')?.value?.trim() || 'HOOD INSIDERZ';
  const brandHandle = $('hd')?.value?.trim() || '@hood_insiderz';
  if (authorEl) authorEl.textContent = brandName;
  if (handleEl) handleEl.textContent = brandHandle;
  if (avatarEl) avatarEl.textContent = brandName.charAt(0) || 'H';

  if (frameEl) {
    frameEl.className = `pub-mockup-card mode-${activeMockupPlatform}`;
  }
}

function openPublishDialog() {
  if (!dlgPub) return;
  const hText = (segs[0]?.h || '').replace(/\*/g, '').trim();
  if ($('pubPostHeadline')) $('pubPostHeadline').textContent = hText || 'عنوان الخبر';
  if ($('pubPostLang')) $('pubPostLang').textContent = (langSpec.flag || '') + ' ' + (langSpec.name || 'العربية');

  const captionInput = $('pubCaptionText');
  if (captionInput) {
    if (!captionInput.value.trim()) {
      captionInput.value = (currentAiResult?.socialCaption) || generateCurrentPostCaption();
    }
    updateCharCounter(captionInput.value);
    syncHashtagChips(captionInput.value);
  }

  const pubCfg = getPublisherConfig();
  if ($('pubWebhookUrl')) $('pubWebhookUrl').value = pubCfg.webhookUrl || '';
  if ($('pubWebhookType')) $('pubWebhookType').value = pubCfg.webhookType || 'discord';

  updateLivePreview();
  dlgPub.showModal();
}

if ($('btnPublish')) $('btnPublish').addEventListener('click', openPublishDialog);
if ($('closePublish') && dlgPub) $('closePublish').addEventListener('click', () => dlgPub.close());

if ($('pubCaptionText')) {
  $('pubCaptionText').addEventListener('input', e => {
    updateCharCounter(e.target.value);
    syncHashtagChips(e.target.value);
    updateLivePreview();
  });
}

if ($('btnSyncPubCaption')) {
  $('btnSyncPubCaption').addEventListener('click', () => {
    const freshCap = (currentAiResult?.socialCaption) || generateCurrentPostCaption();
    if ($('pubCaptionText')) $('pubCaptionText').value = freshCap;
    updateCharCounter(freshCap);
    syncHashtagChips(freshCap);
    updateLivePreview();
    $('msg').textContent = 'تم مزامنة نص المنشور مع محتوى الكانفاس! 🔄';
  });
}

if ($('btnCopyPubCaption')) {
  $('btnCopyPubCaption').addEventListener('click', async () => {
    const text = $('pubCaptionText') ? $('pubCaptionText').value : '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      const prev = $('btnCopyPubCaption').textContent;
      $('btnCopyPubCaption').textContent = '✅ تم النسخ!';
      setTimeout(() => { if ($('btnCopyPubCaption')) $('btnCopyPubCaption').textContent = prev; }, 1800);
    } catch {
      $('msg').textContent = 'تعذر نسخ النص للحافظة.';
    }
  });
}

// 1. Platform Selector Pills
const pubNav = $('pubPlatformNav');
if (pubNav) {
  pubNav.addEventListener('click', e => {
    const tabBtn = e.target.closest('.pub-nav-tab');
    if (!tabBtn) return;
    const tab = tabBtn.dataset.tab;
    pubNav.querySelectorAll('.pub-nav-tab').forEach(b => b.classList.toggle('on', b === tabBtn));

    const channelsContainer = $('pubChannelsContainer');
    const previewCard = $('pubPreviewCard');

    if (tab === 'preview') {
      if (channelsContainer) channelsContainer.style.display = 'none';
      if (previewCard) {
        previewCard.style.display = 'flex';
        updateLivePreview();
      }
    } else {
      if (previewCard) previewCard.style.display = 'none';
      if (channelsContainer) {
        channelsContainer.style.display = 'flex';
        const cards = channelsContainer.querySelectorAll('.pub-channel-card');
        cards.forEach(card => {
          if (tab === 'all') {
            card.style.display = 'flex';
          } else {
            const ch = card.dataset.channel;
            card.style.display = ch === tab ? 'flex' : 'none';
          }
        });
      }
    }
  });
}

// 2. Caption Format Presets
const presetButtons = [
  { id: 'btnFmtTwitter', platform: 'x' },
  { id: 'btnFmtInstagram', platform: 'instagram' },
  { id: 'btnFmtFacebook', platform: 'facebook' },
  { id: 'btnFmtGeneral', platform: 'general' }
];

presetButtons.forEach(({ id, platform }) => {
  const btn = $(id);
  if (!btn) return;
  btn.addEventListener('click', () => {
    const formatted = formatPlatformCaption(getCaptionPayload(platform));
    if ($('pubCaptionText')) $('pubCaptionText').value = formatted;
    updateCharCounter(formatted);
    syncHashtagChips(formatted);
    updateLivePreview();
    $('msg').textContent = `تم تطبيق صياغة المنشور لـ (${platform}) بنجاح! 🎯`;
  });
});

// 3. Gaming Hashtags Bank
const pubHashtagsBank = $('pubHashtagsBank');
if (pubHashtagsBank) {
  pubHashtagsBank.addEventListener('click', e => {
    const chip = e.target.closest('.hashtag-chip');
    if (!chip) return;
    const tag = chip.dataset.tag;
    const capInput = $('pubCaptionText');
    if (!capInput || !tag) return;

    let text = capInput.value;
    if (text.includes(tag)) {
      const regex = new RegExp(`(^|\\s)${tag.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}(?=\\s|$)`, 'g');
      text = text.replace(regex, ' ').trim();
    } else {
      text = text.trim() ? `${text} ${tag}` : tag;
    }
    capInput.value = text;
    updateCharCounter(text);
    syncHashtagChips(text);
    updateLivePreview();
  });
}

// 4. Dedicated Platform Action Cards
if ($('btnCopyTwitterOnly')) {
  $('btnCopyTwitterOnly').addEventListener('click', async () => {
    const twText = formatPlatformCaption(getCaptionPayload('x'));
    try {
      await navigator.clipboard.writeText(twText);
      const prev = $('btnCopyTwitterOnly').textContent;
      $('btnCopyTwitterOnly').textContent = '✅ تم نسخ التغريدة!';
      setTimeout(() => { if ($('btnCopyTwitterOnly')) $('btnCopyTwitterOnly').textContent = prev; }, 1800);
      $('msg').textContent = 'تم نسخ نص التغريدة للحافظة جاهزاً للـ 𝕏! 📋';
    } catch {
      $('msg').textContent = 'تعذر نسخ التغريدة.';
    }
  });
}

const metaSuiteButtons = ['btnPubMetaSuite', 'btnPubMetaSuiteFb'];
metaSuiteButtons.forEach(id => {
  const btn = $(id);
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const caption = $('pubCaptionText') ? $('pubCaptionText').value : '';
    btn.disabled = true;
    $('msg').textContent = 'جاري تحضير البوست لـ Meta Business Suite…';
    try {
      const blob = await renderCanvasToBlob();
      const res = await prepareQuickPublish({
        caption,
        imageBlob: blob,
        platform: 'metaBusinessSuite',
        fileName: 'hood-meta-post.png'
      });
      window.open(res.metaSuiteUrl || 'https://business.facebook.com/latest/composer', '_blank');
      $('msg').textContent = 'تم نسخ الكابشن والصورة للحافظة وتنزيلها! 🚀 تم فتح Meta Business Suite.';
    } catch (err) {
      $('msg').textContent = 'تعذر فتح Meta Business Suite: ' + (err.message || err);
    } finally {
      btn.disabled = false;
    }
  });
});

if ($('btnPubNativeShare')) {
  $('btnPubNativeShare').addEventListener('click', async () => {
    const caption = $('pubCaptionText') ? $('pubCaptionText').value : '';
    const headline = (segs[0]?.h || '').replace(/\*/g, '').trim();
    $('msg').textContent = 'جاري فتح مشاركة الجهاز… 📲';
    try {
      const blob = await renderCanvasToBlob();
      const shared = await sharePostViaWebShare({
        title: headline,
        text: caption,
        imageBlob: blob,
        fileName: 'hood-gaming.png'
      });
      if (shared) {
        $('msg').textContent = 'تمت المشاركة عبر تطبيقات الجهاز بنجاح! 🎉';
      } else {
        $('msg').textContent = 'المشاركة المباشرة غير مدعومة في متصفحك الحالي، جاري فتح النشر السريع.';
        const urls = buildSocialShareUrls({ caption });
        window.open(urls.x, '_blank');
      }
    } catch (err) {
      $('msg').textContent = 'تعذر مشاركة النظام: ' + (err.message || err);
    }
  });
}

// 5. Interactive Live Feed Preview Mockup Switcher
const pubMockTabs = $('pubMockupTabs');
if (pubMockTabs) {
  pubMockTabs.addEventListener('click', e => {
    const btn = e.target.closest('.pub-mock-tab');
    if (!btn) return;
    activeMockupPlatform = btn.dataset.platform || 'x';
    pubMockTabs.querySelectorAll('.pub-mock-tab').forEach(b => b.classList.toggle('on', b === btn));
    updateLivePreview();
  });
}

async function renderCanvasToBlob(){
  EX = 1;
  draw(1e6);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  EX = 0;
  return blob;
}

// 1-Click Platform Quick Publish
const platformButtons = [
  { id: 'btnPubTwitter', platform: 'x', label: '𝕏 (تويتر)' },
  { id: 'btnPubInstagram', platform: 'instagram', label: 'إنستغرام' },
  { id: 'btnPubFacebook', platform: 'facebook', label: 'فيسبوك' },
  { id: 'btnPubWhatsapp', platform: 'whatsapp', label: 'واتساب' },
  { id: 'btnPubTelegram', platform: 'telegram', label: 'تيليجرام' }
];

platformButtons.forEach(({ id, platform, label }) => {
  const btn = $(id);
  if(!btn) return;
  btn.addEventListener('click', async () => {
    const caption = $('pubCaptionText') ? $('pubCaptionText').value : '';
    btn.disabled = true;
    $('msg').textContent = `جاري تحضير المنشور لـ ${label}…`;
    try {
      const blob = await renderCanvasToBlob();
      const res = await prepareQuickPublish({
        caption,
        imageBlob: blob,
        platform,
        fileName: `hood-gaming-${platform}.png`
      });
      if(res.targetUrl){
        window.open(res.targetUrl, '_blank');
      }
      $('msg').textContent = `تم نسخ الكابشن والصورة للحافظة وتنزيلها! 🚀 تم فتح صفحة ${label}.`;
    } catch(err) {
      $('msg').textContent = 'تعذر النشر السريع: ' + (err.message || err);
    } finally {
      btn.disabled = false;
    }
  });
});

// Automated Webhook Dispatch
if($('btnSavePubWebhook')){
  $('btnSavePubWebhook').addEventListener('click', () => {
    const url = $('pubWebhookUrl') ? $('pubWebhookUrl').value.trim() : '';
    const type = $('pubWebhookType') ? $('pubWebhookType').value : 'discord';
    savePublisherConfig({ webhookUrl: url, webhookType: type });
    $('msg').textContent = 'تم حفظ إعدادات الـ Webhook بنجاح! 💾';
    if($('pubWebhookStatus')) $('pubWebhookStatus').textContent = 'تم حفظ الإعدادات ✅';
  });
}

if($('btnDispatchWebhook')){
  $('btnDispatchWebhook').addEventListener('click', async () => {
    const url = $('pubWebhookUrl') ? $('pubWebhookUrl').value.trim() : '';
    const type = $('pubWebhookType') ? $('pubWebhookType').value : 'discord';
    if(!url){
      $('msg').textContent = 'يرجى إدخال رابط Webhook صالح أولاً.';
      if($('pubWebhookStatus')) $('pubWebhookStatus').textContent = '⚠️ يرجى إدخال رابط الـ Webhook أولاً';
      return;
    }

    const btn = $('btnDispatchWebhook');
    btn.disabled = true;
    const statusEl = $('pubWebhookStatus');
    if(statusEl) statusEl.textContent = '⏳ جاري إرسال البوست إلى Webhook...';
    try {
      let dataUrl = null;
      try {
        const blob = await renderCanvasToBlob();
        dataUrl = await new Promise(r => {
          const fr = new FileReader();
          fr.onload = () => r(fr.result);
          fr.readAsDataURL(blob);
        });
      } catch {
        /* image optional */
      }

      await sendSocialWebhook(url, {
        title: (segs[0]?.h || '').replace(/\*/g, '').trim(),
        caption: $('pubCaptionText') ? $('pubCaptionText').value : '',
        game: $('nm')?.value || '',
        tags: $('tg')?.value || '',
        language: curLang,
        accentColor: P,
        imageBase64: dataUrl
      }, { type });

      if(statusEl) statusEl.textContent = '✅ تم الإرسال والنشر عبر الويب هوك بنجاح!';
      $('msg').textContent = 'تم نشر البوست عبر الويب هوك بنجاح! ⚡';
    } catch(err) {
      if(statusEl) statusEl.textContent = '❌ فشل الإرسال: ' + (err.message || err);
      $('msg').textContent = 'فشل إرسال Webhook: ' + (err.message || err);
    } finally {
      btn.disabled = false;
    }
  });
}

// ==========================================
// .hood Project Package Save & Load
// ==========================================
// ==========================================
// .hood Project Package Save & Load
// ==========================================
async function applyLoadedProjectPackage(pkg){
  if(!pkg) return;

  // 1. Restore Logo
  if(pkg.logo && pkg.logo.dataUrl){
    logoDataUrl = pkg.logo.dataUrl;
    await new Promise(resolve => {
      const l = new Image();
      l.onload = () => { logo = l; resolve(); };
      l.onerror = () => { logo = null; resolve(); };
      l.src = logoDataUrl;
    });
  } else {
    logo = null;
    logoDataUrl = null;
  }

  // 2. Restore Media (Image)
  if(pkg.media && pkg.media.dataUrl){
    mediaDataUrl = pkg.media.dataUrl;
    await new Promise(resolve => {
      const m = new Image();
      m.onload = () => {
        img = m;
        resolve();
      };
      m.onerror = () => {
        img = null;
        resolve();
      };
      m.src = mediaDataUrl;
    });
  } else {
    img = null;
    mediaDataUrl = null;
  }

  // 3. Restore all settings and segment inputs
  if(pkg.settings){
    await applyLoadedProjectSettings(pkg.settings);
  }

  // 4. Restore Photo Editor state
  if(pkg.editor && typeof ED !== 'undefined' && ED && typeof ED.restoreState === 'function'){
    await ED.restoreState(pkg.editor);
  } else if(typeof ED !== 'undefined' && ED && typeof ED.clearAll === 'function'){
    ED.clearAll();
  }

  // 5. Default media fit if transform wasn't preserved
  if(pkg.media && pkg.media.dataUrl && !pkg.settings?.mediaTransform){
    FK.image = 'contain';
    fitMedia('contain');
  }

  // 6. Restore mode (image / video / edit)
  const targetMode = pkg.settings?.mode || pkg.metadata?.mode || 'image';
  setMode(targetMode);

  rs();
  refit();
  notifyChange();
}

async function handleProjectFile(file){
  if(!file) return;
  const isHoodOrJson = file.name.endsWith('.hood') || file.name.endsWith('.json') || file.type.includes('json');
  if(!isHoodOrJson) return;

  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const pkg = parseProjectBundle(reader.result);
      await applyLoadedProjectPackage(pkg);
      const title = pkg.metadata?.title || file.name.replace(/\.(hood|json)$/i, '');
      if(projectTabsState){
        projectTabsState = renameTabState(projectTabsState, projectTabsState.activeTabId, title);
        projectTabsState = updateActiveTabBundle(projectTabsState, pkg);
        saveTabsState(projectTabsState);
        renderWorkspaceTabs();
      }
      const isEn = curLang !== 'ar';
      $('msg').textContent = isEn
        ? `Project (${title}) fully loaded with logo, media, and settings! 📂✨`
        : `تم فتح واستعادة مشروع (${title}) بنجاح شامل اللوغو والميديا والإعدادات! 📂✨`;
    } catch(err) {
      const isEn = curLang !== 'ar';
      $('msg').textContent = (isEn ? 'Error reading project file: ' : 'خطأ أثناء قراءة ملف المشروع: ') + (err.message || err);
    }
  };
  reader.readAsText(file);
}

if($('btnSaveProj')){
  $('btnSaveProj').addEventListener('click', () => {
    try {
      const draft = getDraftData();
      const mDataUrl = getMediaDataUrl();
      const lDataUrl = getLogoDataUrl();
      const edState = (typeof ED !== 'undefined' && ED && typeof ED.serializeState === 'function')
        ? ED.serializeState()
        : null;

      const activeTab = getActiveTab(projectTabsState);
      const projTitle = activeTab?.title || $('nm')?.value || 'hood-project';

      const bundle = createProjectBundle({
        title: projTitle,
        lang: curLang,
        mode,
        settings: draft
      }, mDataUrl, lDataUrl);

      bundle.editor = edState;

      const blob = bundleToBlob(bundle);
      const fileName = projTitle.replace(/[^\w\u0600-\u06FF-]/g, '_') + '.hood';
      saveBlob(blob, fileName);
      const isEn = curLang !== 'ar';
      $('msg').textContent = isEn
        ? `Project saved successfully: ${fileName} (includes media, logo & editor) 💾✨`
        : `تم تصدير وحفظ ملف المشروع بنجاح: ${fileName} (يشمل اللوغو والميديا ومحرر الصور) 💾✨`;
    } catch(err) {
      const isEn = curLang !== 'ar';
      $('msg').textContent = (isEn ? 'Failed to save project: ' : 'تعذر حفظ المشروع: ') + (err.message || err);
    }
  });
}

if($('loadProjInput')){
  $('loadProjInput').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    if(!file) return;
    await handleProjectFile(file);
    e.target.value = '';
  });
}

// ==========================================
// Multi-Project Workspace Tabs Management
// ==========================================

function renderWorkspaceTabs(){
  const list = $('wsTabsList');
  if(!list || !projectTabsState || !Array.isArray(projectTabsState.tabs)) return;

  list.innerHTML = '';
  const activeId = projectTabsState.activeTabId;
  const ui = getUiStrings(curLang);
  const wsStrings = ui.workspaceTabs || {
    renameTooltip: 'انقر للتبديل، انقر مزدوجاً لإعادة التسمية',
    dupTooltip: 'تكرار التاب (⎘)',
    closeTooltip: 'إغلاق التاب (✕)'
  };

  projectTabsState.tabs.forEach(tab => {
    const isActive = tab.id === activeId;
    const tabEl = document.createElement('div');
    tabEl.className = 'ws-tab' + (isActive ? ' active' : '');
    tabEl.dataset.id = tab.id;
    tabEl.role = 'tab';
    tabEl.tabIndex = 0;
    tabEl.setAttribute('aria-selected', isActive ? 'true' : 'false');

    tabEl.innerHTML = `
      <span class="ws-tab-icon">🎮</span>
      <span class="ws-tab-title" title="${wsStrings.renameTooltip}">${tab.title}</span>
      <button type="button" class="ws-tab-btn ws-tab-dup" title="${wsStrings.dupTooltip}" aria-label="Duplicate">⎘</button>
      <button type="button" class="ws-tab-btn ws-tab-close" title="${wsStrings.closeTooltip}" aria-label="Close">✕</button>
    `;

    // Click tab to switch
    tabEl.addEventListener('click', e => {
      if(e.target.closest('.ws-tab-btn') || e.target.tagName === 'INPUT') return;
      if(!isActive) switchActiveProjectTab(tab.id);
    });

    // Double click to inline rename
    tabEl.addEventListener('dblclick', e => {
      if(e.target.closest('.ws-tab-btn') || e.target.tagName === 'INPUT') return;
      startInlineRename(tabEl, tab.id);
    });

    // Duplicate button
    const dupBtn = tabEl.querySelector('.ws-tab-dup');
    if(dupBtn){
      dupBtn.addEventListener('click', e => {
        e.stopPropagation();
        duplicateProjectTab(tab.id);
      });
    }

    // Close button
    const closeBtn = tabEl.querySelector('.ws-tab-close');
    if(closeBtn){
      closeBtn.addEventListener('click', e => {
        e.stopPropagation();
        closeProjectTab(tab.id);
      });
    }

    list.appendChild(tabEl);
    if(isActive){
      requestAnimationFrame(() => {
        tabEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      });
    }
  });
}

async function switchActiveProjectTab(targetId){
  if(!projectTabsState || isSwitchingTab) return;
  if(projectTabsState.activeTabId === targetId) return;

  isSwitchingTab = true;
  try {
    // 1. Capture current tab state before leaving
    const outgoingBundle = captureCurrentActiveBundle();
    projectTabsState = switchTabState(projectTabsState, targetId, outgoingBundle);
    saveTabsState(projectTabsState);

    // 2. Target tab
    const targetTab = getActiveTab(projectTabsState);
    if(!targetTab || !targetTab.bundle) return;

    await applyLoadedProjectPackage(targetTab.bundle);
    renderWorkspaceTabs();

    const isEn = curLang !== 'ar';
    $('msg').textContent = isEn
      ? `Switched to project: ${targetTab.title}`
      : `تم التبديل إلى مشروع: ${targetTab.title}`;
  } finally {
    isSwitchingTab = false;
  }
}

async function addNewProjectTab(customTitle = null, customBundle = null){
  if(!projectTabsState) return;
  const outgoingBundle = captureCurrentActiveBundle();
  const nextNum = projectTabsState.tabs.length + 1;
  const title = customTitle || (curLang === 'ar' ? `مشروع ${nextNum}` : `Project ${nextNum}`);
  const bundle = customBundle || createEmptyProjectBundle(title, curLang);

  projectTabsState = updateActiveTabBundle(projectTabsState, outgoingBundle);
  projectTabsState = addTabState(projectTabsState, title, bundle);
  saveTabsState(projectTabsState);

  await applyLoadedProjectPackage(bundle);
  renderWorkspaceTabs();

  const isEn = curLang !== 'ar';
  $('msg').textContent = isEn
    ? `Created new project tab: ${title} ✨`
    : `تم إنشاء تبويب مشروع جديد: ${title} ✨`;
}

async function closeProjectTab(tabId){
  if(!projectTabsState) return;
  if(projectTabsState.tabs.length <= 1){
    const isEn = curLang !== 'ar';
    $('msg').textContent = isEn
      ? 'Cannot close the only open project tab.'
      : 'لا يمكن إغلاق تبويب المشروع الوحيد.';
    return;
  }

  const targetTab = projectTabsState.tabs.find(t => t.id === tabId);
  const isEn = curLang !== 'ar';
  const confirmMsg = isEn
    ? `Close project "${targetTab?.title || 'this project'}"?`
    : `هل أنت متأكد من إغلاق مشروع "${targetTab?.title || 'هذا المشروع'}"؟`;

  if(!window.confirm(confirmMsg)) return;

  const wasActive = projectTabsState.activeTabId === tabId;
  projectTabsState = closeTabState(projectTabsState, tabId);
  saveTabsState(projectTabsState);

  if(wasActive){
    const nextTab = getActiveTab(projectTabsState);
    if(nextTab && nextTab.bundle){
      await applyLoadedProjectPackage(nextTab.bundle);
    }
  }

  renderWorkspaceTabs();
}

async function duplicateProjectTab(tabId){
  if(!projectTabsState) return;
  const currentBundle = captureCurrentActiveBundle();
  projectTabsState = duplicateTabState(projectTabsState, tabId, currentBundle);
  saveTabsState(projectTabsState);

  const activeTab = getActiveTab(projectTabsState);
  if(activeTab && activeTab.bundle){
    await applyLoadedProjectPackage(activeTab.bundle);
  }

  renderWorkspaceTabs();
  const isEn = curLang !== 'ar';
  $('msg').textContent = isEn
    ? `Duplicated project: ${activeTab?.title || 'Project'} ⎘`
    : `تم تكرار المشروع: ${activeTab?.title || 'مشروع'} ⎘`;
}

function startInlineRename(tabEl, tabId){
  const titleSpan = tabEl.querySelector('.ws-tab-title');
  if(!titleSpan) return;
  const currentTitle = titleSpan.textContent.trim();
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'ws-tab-rename-input';
  input.value = currentTitle;

  titleSpan.replaceWith(input);
  input.focus();
  input.select();

  let committed = false;
  const commit = () => {
    if(committed) return;
    committed = true;
    const newTitle = input.value.trim() || currentTitle;
    projectTabsState = renameTabState(projectTabsState, tabId, newTitle);
    if(projectTabsState.activeTabId === tabId && $('nm')){
      $('nm').value = newTitle;
      notifyChange();
    }
    saveTabsState(projectTabsState);
    renderWorkspaceTabs();
  };

  input.addEventListener('keydown', e => {
    if(e.key === 'Enter'){
      e.preventDefault();
      commit();
    } else if(e.key === 'Escape'){
      e.preventDefault();
      committed = true;
      renderWorkspaceTabs();
    }
  });
  input.addEventListener('blur', commit);
}

if($('btnNewProjectTab')){
  $('btnNewProjectTab').addEventListener('click', () => addNewProjectTab());
}
if($('btnDupActiveProject')){
  $('btnDupActiveProject').addEventListener('click', () => {
    if(projectTabsState) duplicateProjectTab(projectTabsState.activeTabId);
  });
}
if($('loadProjNewTabInput')){
  $('loadProjNewTabInput').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const pkg = parseProjectBundle(reader.result);
        const title = pkg.metadata?.title || file.name.replace(/\.(hood|json)$/i, '');
        await addNewProjectTab(title, pkg);
      } catch(err) {
        const isEn = curLang !== 'ar';
        $('msg').textContent = (isEn ? 'Error opening project in new tab: ' : 'خطأ أثناء فتح المشروع في تاب جديد: ') + (err.message || err);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
}


