(function () {
  'use strict';

  /* ================= CONSTANTES E CHAVES ================= */
  const STORAGE_KEY = 'retomando_controle_state_v2';
  const ENCRYPTED_KEY = 'retomando_controle_enc_v2';
  const LEGACY_KEY = 'retomando_o_controle_v1';
  const THEME_KEY = 'retomando_controle_theme';
  const STORAGE_PREFIX = 'retomando_controle_';
  const SCHEMA_VERSION = 2;
  const PBKDF2_ITERATIONS = 600000;
  const AUTO_LOCK_MS = 3 * 60 * 1000;
  const URGE_DURATION_SEC = 180;
  const SAFE_ID_RE = /^[a-z0-9_]{1,64}$/i;
  const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

  const CANONICAL_TRIGGERS = [
    'Cansaço',
    'Estresse',
    'Solidão ou tédio',
    'Ansiedade',
    'Outro'
  ];

  const VALID_GOALS = ['parar', 'reduzir', 'entender', 'valores'];
  const VALID_THEMES = ['auto', 'light', 'dark'];
  const VALID_URGE_OUTCOMES = ['adiei', 'sai_da_tela', 'usei', 'mais_3_min', 'pulado', 'desconhecido'];

  const FRICTION_ITEMS = [
    {
      id: 'f1',
      label: 'Deixar o celular fora do quarto ao dormir (ou longe da cama)',
      hint: 'Carregue antes de dormir ou ative a proteção de bateria (80% a 85%) para preservar a bateria.',
      systemAction: 'battery',
      actionLabel: 'Abrir bateria'
    },
    {
      id: 'f2',
      label: 'Ativar filtro de conteúdo nativo no celular ou DNS particular',
      hint: 'Abre as configurações de rede/DNS do aparelho para ativar filtragem.',
      systemAction: 'dns',
      actionLabel: 'Abrir DNS / Rede'
    },
    {
      id: 'f3',
      label: 'Remover navegadores extras ou atalhos de acesso rápido',
      hint: 'Abre a lista de aplicativos instalados para desinstalar ou desativar.',
      systemAction: 'apps',
      actionLabel: 'Abrir aplicativos'
    },
    {
      id: 'f4',
      label: 'Definir limite noturno de tela nos aplicativos gatilho',
      hint: 'Abre Bem-estar Digital (Android) ou Tempo de Uso (iOS) para travar horários.',
      systemAction: 'wellbeing',
      actionLabel: 'Abrir tempo de tela'
    },
    {
      id: 'f5',
      label: 'Manter uma alternativa pronta ao lado da cama (livro ou água)',
      hint: 'Ajuste físico simples para substituir a tela nos últimos 15 minutos do dia.',
      systemAction: null,
      actionLabel: null
    }
  ];

  /* ================= PONTE NATIVA (PRONTO PARA CAPACITOR / APK) ================= */
  const DeviceBridge = {
    isNative: function () {
      return Boolean(
        window.Capacitor &&
        typeof window.Capacitor.isNativePlatform === 'function' &&
        window.Capacitor.isNativePlatform()
      );
    },
    getPlatform: function () {
      if (window.Capacitor && typeof window.Capacitor.getPlatform === 'function') {
        return window.Capacitor.getPlatform();
      }
      const ua = (navigator.userAgent || '').toLowerCase();
      if (/android/.test(ua)) return 'android-web';
      if (/iphone|ipad|ipod/.test(ua)) return 'ios-web';
      return 'web';
    },
    openSystemScreen: async function (actionKey) {
      const plugins = (window.Capacitor && window.Capacitor.Plugins) ? window.Capacitor.Plugins : {};
      const nativeSettings = plugins.NativeSettings;

      const androidMap = {
        battery: 'battery_optimization',
        dns: 'wireless',
        apps: 'application_details',
        wellbeing: 'usage'
      };
      const iosMap = {
        battery: 'battery',
        dns: 'wifi',
        apps: 'app',
        wellbeing: 'screen_time'
      };

      // 1. Caminho nativo real (APK Android / App iOS via Capacitor)
      if (this.isNative() && nativeSettings && typeof nativeSettings.open === 'function') {
        try {
          await nativeSettings.open({
            optionAndroid: androidMap[actionKey] || 'application',
            optionIOS: iosMap[actionKey] || 'app'
          });
          return;
        } catch (_) {
          // continua para fallback
        }
      }

      // 2. Fallback para Android no navegador (Intents padrão do sistema)
      const plat = this.getPlatform();
      const fallbackGuides = {
        battery: 'No aparelho, abra Configurações > Bateria > Proteção de bateria (limite em 80% a 85%).',
        dns: 'No aparelho, abra Configurações > Rede e internet > DNS particular (ou Ajustes > Tempo de Uso no iPhone).',
        apps: 'No aparelho, abra Configurações > Aplicativos para desinstalar navegadores ou apps gatilho.',
        wellbeing: 'No aparelho, abra Configurações > Bem-estar digital (Android) ou Ajustes > Tempo de Uso (iOS).'
      };

      if (plat === 'android-web') {
        const intentActions = {
          battery: 'android.settings.BATTERY_SAVER_SETTINGS',
          dns: 'android.settings.WIRELESS_SETTINGS',
          apps: 'android.settings.APPLICATION_SETTINGS',
          wellbeing: 'android.settings.USAGE_ACCESS_SETTINGS'
        };
        const act = intentActions[actionKey];
        if (act) {
          try {
            window.location.href = 'intent:#Intent;action=' + act + ';end';
          } catch (_) {}
        }
      }

      showToast(fallbackGuides[actionKey] || 'Abra as configurações do aparelho para ajustar.');
    },
    scheduleSensitiveNotification: async function (sw) {
      const plugins = (window.Capacitor && window.Capacitor.Plugins) ? window.Capacitor.Plugins : {};
      const localNotif = plugins.LocalNotifications;
      if (!this.isNative() || !localNotif) return false;
      try {
        await localNotif.cancel({ notifications: [{ id: 1001 }] });
        if (!sw || !sw.enabled || !TIME_RE.test(sw.start)) return true;
        const perm = await localNotif.requestPermissions();
        if (!perm || perm.display !== 'granted') return false;
        const parts = sw.start.split(':').map(Number);
        await localNotif.schedule({
          notifications: [
            {
              id: 1001,
              title: 'Retomando o Controle',
              body: 'Horário sensível iniciado. Abra para revisar seu plano.',
              schedule: {
                on: { hour: parts[0], minute: parts[1] },
                repeats: true,
                allowWhileIdle: true
              }
            }
          ]
        });
        return true;
      } catch (_) {
        return false;
      }
    }
  };

  const OFFSCREEN_ACTIONS = {
    'Cansaço': 'Deixe o aparelho em outro cômodo, lave o rosto com água fria ou deite sem tela.',
    'Estresse': 'Saia do ambiente por 3 minutos, tome um copo de água e solte os ombros.',
    'Solidão ou tédio': 'Mande uma mensagem breve para alguém ou mude de cômodo para fazer uma tarefa curta.',
    'Ansiedade': 'Apoie os pés no chão, faça 5 ciclos lentos de expiração longa e afaste o celular.',
    'Outro': 'Afaste o aparelho do alcance das mãos e faça uma atividade física simples por 2 minutos.'
  };

  const LEARN_CARDS = [
    {
      id: 'l1',
      title: 'Impulsos mudam com o tempo',
      body: 'Muitos impulsos mudam de intensidade com o tempo. Mesmo quando não diminuem, você pode escolher não agir de imediato.'
    },
    {
      id: 'l2',
      title: 'Querer e gostar podem andar separados',
      body: 'Pesquisas sobre recompensa distinguem "querer" (impulso de buscar) de "gostar" (prazer sentido). Em algumas pessoas os dois andam separados; em outras, não.'
    },
    {
      id: 'l3',
      title: 'A armadilha de tentar não pensar nisso',
      body: 'Tentar expulsar um pensamento à força pode manter a mente vigiando o próprio tema (Wegner, 1994). Observar o pensamento sem brigar com ele reduz esse esforço.'
    },
    {
      id: 'l4',
      title: 'Frequência não é sinônimo de perda de controle',
      body: 'Na CID-11 (6C72), o foco é perda persistente de controle com prejuízo funcional, e não apenas a frequência ou o conflito com valores pessoais.'
    },
    {
      id: 'l5',
      title: 'Um episódio não apaga o que você praticou',
      body: 'Encarar um episódio como fracasso definitivo aumenta o risco de repetir o comportamento logo em seguida. Revisar o contexto em 24 horas ajuda a ajustar o plano.'
    }
  ];

  const TRIAGE_QUESTIONS = [
    { id: 'q1', text: 'Nos últimos meses, senti dificuldade persistente para interromper ou adiar o consumo quando decidi parar.' },
    { id: 'q2', text: 'Tentei reduzir ou parar várias vezes sem conseguir sustentar a mudança.' },
    { id: 'q3', text: 'Continuei consumindo mesmo quando isso trouxe prejuízo ao sono, estudos, trabalho ou relações.' },
    { id: 'q4', text: 'Continuei consumindo mesmo sentindo pouca ou nenhuma satisfação real durante ou depois.' },
    { id: 'q5', text: 'Grande parte do meu sofrimento vem do choque entre esse comportamento e meus valores pessoais ou crenças.' },
    { id: 'q6', text: 'Uso com frequência para aliviar estresse, solidão, tédio ou cansaço.' }
  ];

  /* ================= ESTADO EM MEMÓRIA ================= */
  let appState = null;
  let sessionCryptoKey = null;
  let sessionSaltB64 = null;
  let isPinProtected = false;
  let isUnlocked = false;
  let isLockingSession = false;
  let loadFailed = false;
  let corruptedRawMemory = null;
  let discardedRawMemory = null;
  let saveQueue = Promise.resolve();
  let autoLockTimerId = null;
  let sensitiveWindowIntervalId = null;
  let pendingUrgeEvents = [];
  let showPostUsePrompt = false;

  // Foco e modais
  const activeModalStack = [];
  let lastFocusedElement = null;
  let confirmCallback = null;
  let toastTimeoutId = null;

  // Estado dos formulários (sempre sem pré-seleção)
  let checkinDraft = {
    sleep: null,
    emotion: null,
    stress: null,
    urge: null,
    outcome: null
  };

  let wantLikeDraft = {
    want: null,
    like: null
  };

  let triageAnswers = {};

  // Estado do fluxo de impulso
  let urgeFlow = {
    active: false,
    withoutUnlock: false,
    step: 1,
    intensityBefore: null,
    intensityAfter: null,
    trigger: null,
    outcome: null,
    matchedPlanId: null,
    isPaused: false,
    soundEnabled: false,
    endAt: 0,
    remainingSec: URGE_DURATION_SEC,
    breathElapsedSec: 0,
    lastTickMs: 0,
    timerIntervalId: null,
    waveRafId: null,
    waveStartMs: 0,
    lastAnnouncedBucket: null,
    wakeLockSentinel: null,
    audioCtx: null,
    lastPhase: null
  };

  // Estado do onboarding
  let onboardingDraft = {
    goal: null,
    windowEnabled: false
  };

  /* ================= UTILITÁRIOS DE DATA E ID ================= */
  function getLocalDateKey(d) {
    const dt = d instanceof Date ? d : new Date();
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function formatDateBr(dateKey) {
    if (!DATE_KEY_RE.test(String(dateKey || ''))) return '';
    const parts = dateKey.split('-');
    return parts[2] + '/' + parts[1];
  }

  function formatTimeBr(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function makeId(prefix) {
    const rand = Math.random().toString(36).slice(2, 8);
    return prefix + '_' + Date.now().toString(36) + '_' + rand;
  }

  function isValidId(val) {
    return typeof val === 'string' && SAFE_ID_RE.test(val);
  }

  function clampInt(val, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    const r = Math.round(n);
    if (r < min || r > max) return null;
    return r;
  }

  function cleanStr(val, maxLen) {
    if (typeof val !== 'string') return '';
    return val.trim().slice(0, maxLen);
  }

  function normalizeTrigger(val) {
    if (typeof val !== 'string') return 'Outro';
    const v = val.trim();
    if (CANONICAL_TRIGGERS.includes(v)) return v;
    const lower = v.toLowerCase();
    if (lower.includes('cansa')) return 'Cansaço';
    if (lower.includes('estress')) return 'Estresse';
    if (lower.includes('solid') || lower.includes('tédio') || lower.includes('tedio')) return 'Solidão ou tédio';
    if (lower.includes('ansied')) return 'Ansiedade';
    return 'Outro';
  }

  function normalizeOutcomeCode(val) {
    if (typeof val === 'string' && VALID_URGE_OUTCOMES.includes(val)) {
      return val;
    }
    return 'desconhecido';
  }

  function formatVariation(diff) {
    if (!Number.isFinite(diff)) return 'Ainda sem dados';
    const rounded = Math.round(diff * 10) / 10;
    const str = Math.abs(rounded).toFixed(1).replace('.', ',');
    if (rounded < 0) return '-' + str + ' pts (queda)';
    if (rounded > 0) return '+' + str + ' pts (aumento)';
    return '0 pts';
  }

  function getDefaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      onboardingDone: false,
      goal: 'reduzir',
      sensitiveWindow: {
        enabled: false,
        start: '22:00',
        end: '00:30'
      },
      frictionChecked: [],
      plans: [
        {
          id: 'sug_1',
          trigger: 'Cansaço',
          ifText: 'eu levar o celular para a cama depois das 22h30',
          thenText: 'deixar o aparelho fora do quarto (ou longe do alcance) e ler 5 páginas',
          active: false,
          isSuggestion: true
        },
        {
          id: 'sug_2',
          trigger: 'Estresse',
          ifText: 'eu sentir vontade forte depois de um dia tenso',
          thenText: 'abrir a travessia de 3 minutos e beber um copo de água na cozinha',
          active: false,
          isSuggestion: true
        },
        {
          id: 'sug_3',
          trigger: 'Solidão ou tédio',
          ifText: 'eu ficar sozinho sem tarefa definida na tela',
          thenText: 'fechar a aba, levantar da cadeira e fazer uma pausa fora da tela',
          active: false,
          isSuggestion: true
        }
      ],
      checkins: [],
      urgeEvents: [],
      lapseLogs: [],
      planActivations: [],
      wantLikeLogs: []
    };
  }

  /* ================= VALIDAÇÃO E NORMALIZAÇÃO ================= */
  function validateAndNormalizeState(rawObj, mode) {
    const strict = mode === 'strict';
    if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
      return { ok: false, error: 'Formato de arquivo inválido.' };
    }

    const base = getDefaultState();
    let discardedCount = 0;

    if (strict && rawObj.schemaVersion !== undefined && rawObj.schemaVersion !== 1 && rawObj.schemaVersion !== 2) {
      return { ok: false, error: 'Versão de backup não suportada.' };
    }

    base.onboardingDone = Boolean(rawObj.onboardingDone);
    if (typeof rawObj.goal === 'string' && VALID_GOALS.includes(rawObj.goal)) {
      base.goal = rawObj.goal;
    } else if (strict && rawObj.goal !== undefined) {
      return { ok: false, error: 'Objetivo inválido no backup.' };
    }

    if (rawObj.sensitiveWindow && typeof rawObj.sensitiveWindow === 'object') {
      const sw = rawObj.sensitiveWindow;
      const startOk = typeof sw.start === 'string' && TIME_RE.test(sw.start);
      const endOk = typeof sw.end === 'string' && TIME_RE.test(sw.end);
      if (strict && ((sw.start !== undefined && !startOk) || (sw.end !== undefined && !endOk))) {
        return { ok: false, error: 'Horário sensível inválido no backup.' };
      }
      base.sensitiveWindow = {
        enabled: Boolean(sw.enabled),
        start: startOk ? sw.start : '22:00',
        end: endOk ? sw.end : '00:30'
      };
    }

    if (rawObj.frictionChecked !== undefined) {
      if (!Array.isArray(rawObj.frictionChecked)) {
        if (strict) return { ok: false, error: 'Lista de ajustes de ambiente inválida.' };
        discardedCount++;
      } else {
        const validIds = new Set(FRICTION_ITEMS.map((i) => i.id));
        const seen = new Set();
        rawObj.frictionChecked.forEach((fid) => {
          if (typeof fid === 'string' && validIds.has(fid)) {
            seen.add(fid);
          } else {
            discardedCount++;
          }
        });
        base.frictionChecked = Array.from(seen);
      }
    }

    if (rawObj.plans !== undefined) {
      if (!Array.isArray(rawObj.plans)) {
        if (strict) return { ok: false, error: 'Lista de planos inválida.' };
        discardedCount++;
      } else {
        const outPlans = [];
        for (let i = 0; i < rawObj.plans.length; i++) {
          const p = rawObj.plans[i];
          if (!p || typeof p !== 'object' || !isValidId(p.id) || typeof p.ifText !== 'string' || typeof p.thenText !== 'string') {
            if (strict) return { ok: false, error: 'Plano com formato inválido.' };
            discardedCount++;
            continue;
          }
          const ifT = cleanStr(p.ifText, 160);
          const thenT = cleanStr(p.thenText, 160);
          if (!ifT || !thenT) {
            if (strict) return { ok: false, error: 'Plano vazio no backup.' };
            discardedCount++;
            continue;
          }
          outPlans.push({
            id: p.id,
            trigger: normalizeTrigger(p.trigger),
            ifText: ifT,
            thenText: thenT,
            active: Boolean(p.active),
            isSuggestion: Boolean(p.isSuggestion)
          });
        }
        base.plans = outPlans;
      }
    }

    if (rawObj.checkins !== undefined) {
      if (!Array.isArray(rawObj.checkins)) {
        if (strict) return { ok: false, error: 'Lista de check-ins inválida.' };
        discardedCount++;
      } else {
        const outCheckins = [];
        for (let i = 0; i < rawObj.checkins.length; i++) {
          const c = rawObj.checkins[i];
          const stress = c ? clampInt(c.stress, 0, 10) : null;
          const urge = c ? clampInt(c.urge, 0, 10) : null;
          if (!c || typeof c !== 'object' || !isValidId(c.id) || !DATE_KEY_RE.test(String(c.date || '')) || stress === null || urge === null) {
            if (strict) return { ok: false, error: 'Registro de check-in inválido.' };
            discardedCount++;
            continue;
          }
          outCheckins.push({
            id: c.id,
            ts: Number.isFinite(Number(c.ts)) ? Number(c.ts) : Date.now(),
            date: c.date,
            sleep: cleanStr(c.sleep || 'Regular', 32),
            emotion: normalizeTrigger(c.emotion || 'Outro') === 'Outro' && c.emotion === 'Estável' ? 'Estável' : normalizeTrigger(c.emotion),
            stress: stress,
            urge: urge,
            outcome: cleanStr(c.outcome || 'Registrado', 64)
          });
        }
        base.checkins = outCheckins;
      }
    }

    if (rawObj.urgeEvents !== undefined) {
      if (!Array.isArray(rawObj.urgeEvents)) {
        if (strict) return { ok: false, error: 'Lista de travessias inválida.' };
        discardedCount++;
      } else {
        const outUrges = [];
        for (let i = 0; i < rawObj.urgeEvents.length; i++) {
          const u = rawObj.urgeEvents[i];
          const antes = u ? clampInt(u.intensidadeAntes, 0, 10) : null;
          const depois = u && u.intensidadeDepois !== null && u.intensidadeDepois !== undefined ? clampInt(u.intensidadeDepois, 0, 10) : null;
          const tsVal = u ? Number(u.ts) : NaN;
          if (!u || typeof u !== 'object' || !isValidId(u.id) || !Number.isFinite(tsVal) || antes === null) {
            if (strict) return { ok: false, error: 'Evento de travessia inválido.' };
            discardedCount++;
            continue;
          }
          if (strict && u.intensidadeDepois !== null && u.intensidadeDepois !== undefined && depois === null) {
            return { ok: false, error: 'Intensidade final inválida em travessia.' };
          }
          const respSec = clampInt(u.respiracaoSeg !== undefined ? u.respiracaoSeg : 0, 0, 3600);
          outUrges.push({
            id: u.id,
            ts: tsVal,
            date: DATE_KEY_RE.test(String(u.date || '')) ? u.date : getLocalDateKey(new Date(tsVal)),
            intensidadeAntes: antes,
            intensidadeDepois: depois,
            gatilho: u.gatilho ? normalizeTrigger(u.gatilho) : null,
            planoId: isValidId(u.planoId) ? u.planoId : null,
            desfecho: normalizeOutcomeCode(u.desfecho),
            respiracaoSeg: respSec !== null ? respSec : 0,
            completouTimer: Boolean(u.completouTimer)
          });
        }
        base.urgeEvents = outUrges;
      }
    }

    if (rawObj.lapseLogs !== undefined) {
      if (!Array.isArray(rawObj.lapseLogs)) {
        if (strict) return { ok: false, error: 'Lista de revisões de 24h inválida.' };
        discardedCount++;
      } else {
        const outLapses = [];
        for (let i = 0; i < rawObj.lapseLogs.length; i++) {
          const l = rawObj.lapseLogs[i];
          if (!l || typeof l !== 'object' || !isValidId(l.id)) {
            if (strict) return { ok: false, error: 'Revisão de 24h inválida.' };
            discardedCount++;
            continue;
          }
          const tsVal = Number.isFinite(Number(l.ts)) ? Number(l.ts) : Date.now();
          outLapses.push({
            id: l.id,
            ts: tsVal,
            date: DATE_KEY_RE.test(String(l.date || '')) ? l.date : getLocalDateKey(new Date(tsVal)),
            trigger: normalizeTrigger(l.trigger),
            barrier: cleanStr(l.barrier || '', 160),
            thought: cleanStr(l.thought || '', 160),
            adjustment: cleanStr(l.adjustment || '', 160)
          });
        }
        base.lapseLogs = outLapses;
      }
    }

    if (rawObj.planActivations !== undefined) {
      if (!Array.isArray(rawObj.planActivations)) {
        if (strict) return { ok: false, error: 'Histórico de planos inválido.' };
        discardedCount++;
      } else {
        const outActs = [];
        for (let i = 0; i < rawObj.planActivations.length; i++) {
          const a = rawObj.planActivations[i];
          if (!a || typeof a !== 'object' || !isValidId(a.id)) {
            if (strict) return { ok: false, error: 'Item de histórico de plano inválido.' };
            discardedCount++;
            continue;
          }
          const tsVal = Number.isFinite(Number(a.ts)) ? Number(a.ts) : Date.now();
          outActs.push({
            id: a.id,
            ts: tsVal,
            date: DATE_KEY_RE.test(String(a.date || '')) ? a.date : getLocalDateKey(new Date(tsVal)),
            planoId: isValidId(a.planoId) ? a.planoId : null,
            planoResumo: cleanStr(a.planoResumo || 'Plano aplicado', 180)
          });
        }
        base.planActivations = outActs;
      }
    }

    if (rawObj.wantLikeLogs !== undefined) {
      if (!Array.isArray(rawObj.wantLikeLogs)) {
        if (strict) return { ok: false, error: 'Lista Querer vs. Gostar inválida.' };
        discardedCount++;
      } else {
        const outWL = [];
        for (let i = 0; i < rawObj.wantLikeLogs.length; i++) {
          const w = rawObj.wantLikeLogs[i];
          const wv = w ? clampInt(w.want, 0, 10) : null;
          const lv = w ? clampInt(w.like, 0, 10) : null;
          if (!w || typeof w !== 'object' || !isValidId(w.id) || wv === null || lv === null) {
            if (strict) return { ok: false, error: 'Registro Querer vs. Gostar inválido.' };
            discardedCount++;
            continue;
          }
          const tsVal = Number.isFinite(Number(w.ts)) ? Number(w.ts) : Date.now();
          outWL.push({
            id: w.id,
            ts: tsVal,
            date: DATE_KEY_RE.test(String(w.date || '')) ? w.date : getLocalDateKey(new Date(tsVal)),
            want: wv,
            like: lv
          });
        }
        base.wantLikeLogs = outWL;
      }
    }

    return { ok: true, state: base, discardedCount: discardedCount };
  }

  /* ================= WEB CRYPTO (PBKDF2-SHA256 + AES-GCM) ================= */
  function bytesToB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  async function deriveAesKey(secret, saltBytes) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256'
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptWithSessionKey(plainText) {
    if (!sessionCryptoKey || !sessionSaltB64) {
      throw new Error('Chave de sessão indisponível.');
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plainText);
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      sessionCryptoKey,
      encoded
    );
    return JSON.stringify({
      v: 2,
      kdf: 'PBKDF2-SHA256',
      iter: PBKDF2_ITERATIONS,
      salt: sessionSaltB64,
      iv: bytesToB64(iv),
      ct: bytesToB64(new Uint8Array(cipherBuf))
    });
  }

  async function decryptEnvelope(envelopeStr, secret) {
    const env = JSON.parse(envelopeStr);
    if (!env || !env.salt || !env.iv || !env.ct) {
      throw new Error('Envelope cifrado inválido.');
    }
    const saltBytes = b64ToBytes(env.salt);
    const ivBytes = b64ToBytes(env.iv);
    const ctBytes = b64ToBytes(env.ct);
    const key = await deriveAesKey(secret, saltBytes);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes },
      key,
      ctBytes
    );
    const plainText = new TextDecoder().decode(plainBuf);
    return { plainText: plainText, key: key, saltB64: env.salt };
  }

  /* ================= PERSISTÊNCIA SERIALIZADA E SEGURANÇA ================= */
  function persistState() {
    if (loadFailed || isLockingSession || !appState) return saveQueue;
    const snapshot = JSON.stringify(appState);

    saveQueue = saveQueue
      .then(async () => {
        if (loadFailed || isLockingSession) return;
        if (isPinProtected) {
          if (!sessionCryptoKey) return;
          const envelope = await encryptWithSessionKey(snapshot);
          localStorage.setItem(ENCRYPTED_KEY, envelope);
          localStorage.removeItem(STORAGE_KEY);
        } else {
          localStorage.setItem(STORAGE_KEY, snapshot);
          localStorage.removeItem(ENCRYPTED_KEY);
        }
      })
      .catch(() => {
        showToast('Não foi possível salvar no armazenamento local.');
      });

    return saveQueue;
  }

  function wipeAllAppStorageKeys() {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(STORAGE_PREFIX) || k === LEGACY_KEY)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    corruptedRawMemory = null;
    discardedRawMemory = null;
  }

  async function lockSessionNow() {
    if (!isPinProtected || !isUnlocked || isLockingSession) return;
    isLockingSession = true;
    try {
      await saveQueue;
    } catch (_) {
      // ignora erro pendente antes de limpar memoria
    }
    sessionCryptoKey = null;
    sessionSaltB64 = null;
    appState = null;
    isUnlocked = false;
    isLockingSession = false;

    document.getElementById('btn-lock-now').classList.add('hidden');
    document.getElementById('pin-unlock-input').value = '';
    document.getElementById('pin-unlock-error').classList.add('hidden');
    openDialog('pin-unlock-modal', { allowEscape: false });
  }

  function scheduleAutoLock() {
    if (autoLockTimerId) {
      clearTimeout(autoLockTimerId);
      autoLockTimerId = null;
    }
    if (!isPinProtected || !isUnlocked) return;
    autoLockTimerId = setTimeout(() => {
      if (document.visibilityState === 'hidden') {
        lockSessionNow();
      }
    }, AUTO_LOCK_MS);
  }

  function triggerCorruptedRecovery(rawString, fromPin) {
    loadFailed = true;
    corruptedRawMemory = rawString;
    // N1: nunca gravar JSON decifrado em localStorage quando veio do caminho com PIN
    if (!fromPin && typeof rawString === 'string') {
      try {
        localStorage.setItem(STORAGE_KEY + '_corrompido_' + Date.now(), rawString);
      } catch (_) {}
    }
    const banner = document.getElementById('recovery-banner');
    const txt = document.getElementById('recovery-banner-text');
    txt.textContent = fromPin
      ? 'Os dados decifrados apresentaram erro de formato. A cópia ficou apenas em memória para não expor seu conteúdo.'
      : 'Os dados salvos neste navegador apresentaram erro de formato. Nenhuma gravação será feita até você escolher abaixo.';
    banner.classList.remove('hidden');
  }

  function showDiscardedNotice(rawString, count, fromPin) {
    discardedRawMemory = rawString;
    if (!fromPin && typeof rawString === 'string') {
      try {
        localStorage.setItem(STORAGE_KEY + '_descartado_' + Date.now(), rawString);
      } catch (_) {}
    }
    const banner = document.getElementById('discarded-banner');
    const txt = document.getElementById('discarded-banner-text');
    txt.textContent = count + (count === 1 ? ' item inválido foi ignorado' : ' itens inválidos foram ignorados') + ' ao carregar seus registros. Você pode baixar a cópia bruta se quiser.';
    banner.classList.remove('hidden');
  }

  function downloadTextFile(filename, content) {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function migrateLegacyV1IfPresent() {
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (!legacy || localStorage.getItem(STORAGE_KEY) || localStorage.getItem(ENCRYPTED_KEY)) {
      return null;
    }
    try {
      const parsed = JSON.parse(legacy);
      const res = validateAndNormalizeState(parsed, 'tolerant');
      if (res.ok) {
        localStorage.removeItem(LEGACY_KEY);
        return res;
      }
    } catch (_) {}
    return null;
  }

  /* ================= TEMA E THEME-COLOR ================= */
  function getStoredTheme() {
    const t = localStorage.getItem(THEME_KEY);
    return VALID_THEMES.includes(t) ? t : 'auto';
  }

  function updateThemeColorMeta(themePref) {
    const meta = document.getElementById('meta-theme-color');
    if (!meta) return;
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = themePref === 'dark' || (themePref === 'auto' && prefersDark);
    meta.setAttribute('content', isDark ? '#0B0D10' : '#F5F6F8');
  }

  function applyThemePreference(pref) {
    const valid = VALID_THEMES.includes(pref) ? pref : 'auto';
    localStorage.setItem(THEME_KEY, valid);
    if (valid === 'auto') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', valid);
    }
    updateThemeColorMeta(valid);

    document.querySelectorAll('[data-theme-val]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.themeVal === valid ? 'true' : 'false');
    });
  }

  /* ================= TOAST E MODAIS (ACESSIBILIDADE / INERT / TRAP) ================= */
  function showToast(message) {
    const el = document.getElementById('app-toast');
    if (!el) return;
    el.textContent = '';
    requestAnimationFrame(() => {
      el.textContent = message;
      el.classList.add('visible');
    });
    if (toastTimeoutId) clearTimeout(toastTimeoutId);
    toastTimeoutId = setTimeout(() => {
      el.classList.remove('visible');
    }, 3800);
  }

  function getFocusableElements(container) {
    const selectors = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selectors)).filter((el) => {
      return el.offsetParent !== null && !el.closest('.hidden');
    });
  }

  function syncInertState() {
    const appRoot = document.getElementById('app-root');
    const topModalId = activeModalStack.length > 0 ? activeModalStack[activeModalStack.length - 1].id : null;

    if (appRoot) {
      if (topModalId) {
        appRoot.setAttribute('inert', '');
        appRoot.setAttribute('aria-hidden', 'true');
      } else {
        appRoot.removeAttribute('inert');
        appRoot.removeAttribute('aria-hidden');
      }
    }

    const allModalIds = ['pin-unlock-modal', 'onboarding-modal', 'urge-flow-modal', 'confirm-modal', 'urgent-help-modal'];
    allModalIds.forEach((id) => {
      const m = document.getElementById(id);
      if (!m) return;
      if (id === topModalId) {
        m.removeAttribute('inert');
        m.removeAttribute('aria-hidden');
      } else if (!m.classList.contains('hidden')) {
        m.setAttribute('inert', '');
        m.setAttribute('aria-hidden', 'true');
      }
    });
  }

  function openDialog(modalId, options) {
    const opts = options || {};
    const modal = document.getElementById(modalId);
    if (!modal) return;

    // Só grava lastFocusedElement quando não há nenhum diálogo aberto
    if (activeModalStack.length === 0 && document.activeElement instanceof HTMLElement) {
      lastFocusedElement = document.activeElement;
    }

    const existingIdx = activeModalStack.findIndex((item) => item.id === modalId);
    if (existingIdx !== -1) {
      activeModalStack.splice(existingIdx, 1);
    }
    activeModalStack.push({ id: modalId, allowEscape: opts.allowEscape !== false });
    modal.classList.remove('hidden');
    syncInertState();

    const focusables = getFocusableElements(modal);
    if (focusables.length > 0) {
      focusables[0].focus();
    }
  }

  function closeDialog(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add('hidden');
    modal.removeAttribute('inert');
    modal.removeAttribute('aria-hidden');

    const idx = activeModalStack.findIndex((item) => item.id === modalId);
    if (idx !== -1) {
      activeModalStack.splice(idx, 1);
    }
    syncInertState();

    if (activeModalStack.length > 0) {
      const topModal = document.getElementById(activeModalStack[activeModalStack.length - 1].id);
      if (topModal) {
        const f = getFocusableElements(topModal);
        if (f.length > 0) f[0].focus();
      }
    } else if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
      lastFocusedElement = null;
    }
  }

  function openConfirm(config) {
    document.getElementById('confirm-title').textContent = config.title || 'Confirmar ação';
    document.getElementById('confirm-message').textContent = config.message || '';
    document.getElementById('btn-confirm-ok').textContent = config.okLabel || 'Confirmar';
    const exportBtn = document.getElementById('btn-confirm-export-first');
    if (config.offerExport && appState && isUnlocked) {
      exportBtn.classList.remove('hidden');
    } else {
      exportBtn.classList.add('hidden');
    }
    confirmCallback = typeof config.onConfirm === 'function' ? config.onConfirm : null;
    openDialog('confirm-modal', { allowEscape: true });
  }

  function handleGlobalKeydown(e) {
    if (activeModalStack.length === 0) return;
    const top = activeModalStack[activeModalStack.length - 1];
    const modal = document.getElementById(top.id);
    if (!modal) return;

    if (e.key === 'Escape' && top.allowEscape) {
      e.preventDefault();
      if (top.id === 'urge-flow-modal') {
        finalizeUrgeFlow();
      } else {
        closeDialog(top.id);
      }
      return;
    }

    if (e.key === 'Tab') {
      const focusables = getFocusableElements(modal);
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !modal.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last || !modal.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  }

  /* ================= VOCABULÁRIO ADAPTADO AO OBJETIVO ================= */
  function getGoalCopy(goal) {
    switch (goal) {
      case 'parar':
        return {
          subtitle: 'Objetivo atual: parar por completo.',
          reviewTitle: 'O que você percebeu? (Revisão de 24h)',
          checkinOutcomes: [
            { value: 'Sem consumo', label: 'Sem consumo' },
            { value: 'Atravessei vontade', label: 'Atravessei vontade' },
            { value: 'Houve consumo', label: 'Houve consumo' }
          ]
        };
      case 'entender':
        return {
          subtitle: 'Objetivo atual: entender meu padrão.',
          reviewTitle: 'O que você percebeu no episódio? (Revisão de 24h)',
          checkinOutcomes: [
            { value: 'Dia sem uso', label: 'Dia sem uso' },
            { value: 'Observei vontade', label: 'Observei vontade' },
            { value: 'Houve uso (quero observar)', label: 'Houve uso (quero observar)' }
          ]
        };
      case 'valores':
        return {
          subtitle: 'Objetivo atual: alinhar com meus valores.',
          reviewTitle: 'O que se afastou dos seus valores? (Revisão de 24h)',
          checkinOutcomes: [
            { value: 'Alinhado aos valores', label: 'Alinhado aos valores' },
            { value: 'Pausei para escolher', label: 'Pausei para escolher' },
            { value: 'Fora do que escolhi', label: 'Fora do que escolhi' }
          ]
        };
      case 'reduzir':
      default:
        return {
          subtitle: 'Objetivo atual: reduzir o consumo.',
          reviewTitle: 'O que você percebeu? (Revisão de 24h)',
          checkinOutcomes: [
            { value: 'Sem consumo', label: 'Sem consumo' },
            { value: 'Adiei ou reduzi', label: 'Adiei ou reduzi' },
            { value: 'Acima do que queria', label: 'Acima do que queria' }
          ]
        };
    }
  }

  /* ================= NAVEGAÇÃO (4 ABAS) ================= */
  function switchTab(tabName) {
    const panels = document.querySelectorAll('[data-tab-panel]');
    panels.forEach((p) => {
      if (p.dataset.tabPanel === tabName) {
        p.classList.remove('hidden');
      } else {
        p.classList.add('hidden');
      }
    });

    document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      if (btn.dataset.navTab === tabName) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    const floatingBar = document.getElementById('floating-urge-bar');
    if (floatingBar) {
      if (tabName === 'hoje') {
        floatingBar.classList.add('hidden');
      } else {
        floatingBar.classList.remove('hidden');
      }
    }

    if (tabName === 'registro' && appState) {
      renderRegistroTab();
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ================= RENDERIZAÇÃO: HOJE ================= */
  function getContextualGreeting() {
    const h = new Date().getHours();
    if (h >= 22 || h < 5) return 'Como está sua noite agora?';
    if (h < 12) return 'Como você começa o dia?';
    if (h < 18) return 'Como você está agora?';
    return 'Como está o fim do seu dia?';
  }

  function isInsideSensitiveWindow(sw) {
    if (!sw || !sw.enabled || !TIME_RE.test(sw.start) || !TIME_RE.test(sw.end)) return false;
    const now = new Date();
    const cur = now.getHours() * 60 + now.getMinutes();
    const sParts = sw.start.split(':').map(Number);
    const eParts = sw.end.split(':').map(Number);
    const startMin = sParts[0] * 60 + sParts[1];
    const endMin = eParts[0] * 60 + eParts[1];
    if (startMin <= endMin) {
      return cur >= startMin && cur <= endMin;
    }
    return cur >= startMin || cur <= endMin;
  }

  function findBestPlanForTrigger(trigger) {
    if (!appState || !Array.isArray(appState.plans) || appState.plans.length === 0) return null;
    const norm = trigger ? normalizeTrigger(trigger) : null;
    const activePlans = appState.plans.filter((p) => p.active);
    if (norm) {
      const exactActive = activePlans.find((p) => p.trigger === norm);
      if (exactActive) return exactActive;
    }
    if (activePlans.length > 0) return activePlans[0];
    if (norm) {
      const exactSug = appState.plans.find((p) => p.trigger === norm);
      if (exactSug) return exactSug;
    }
    return appState.plans[0];
  }

  function evaluateSensitiveWindow() {
    const banner = document.getElementById('sensitive-window-banner');
    if (!banner || !appState || !isUnlocked) return;
    if (!isInsideSensitiveWindow(appState.sensitiveWindow)) {
      banner.classList.add('hidden');
      return;
    }
    banner.classList.remove('hidden');
    const txt = document.getElementById('sensitive-window-text');
    const box = document.getElementById('sensitive-window-plan-box');
    box.textContent = '';

    const plan = findBestPlanForTrigger(null);
    if (plan && plan.active) {
      txt.textContent = 'Sua regra preparada: Se ' + plan.ifText + ', então ' + plan.thenText + '.';
    } else if (plan) {
      txt.textContent = 'Sugestão (ainda não é sua regra): Se ' + plan.ifText + ', então ' + plan.thenText + '.';
      const acceptBtn = document.createElement('button');
      acceptBtn.type = 'button';
      acceptBtn.className = 'btn-outline btn-compact';
      acceptBtn.textContent = 'Aceitar como meu plano';
      acceptBtn.dataset.acceptPlanId = plan.id;
      box.appendChild(acceptBtn);
    } else {
      txt.textContent = 'Você está na faixa horária marcada como sensível (' + appState.sensitiveWindow.start + ' às ' + appState.sensitiveWindow.end + ').';
    }
  }

  function computeWeeklyReviewText() {
    if (!appState) return '';
    const events = appState.urgeEvents;
    if (events.length < 5) {
      return 'Depois de 5 travessias registradas, aparecerá aqui uma síntese dos horários e da variação de intensidade.';
    }
    const recent = events.slice(-7);
    let nightCount = 0;
    const diffs = [];
    const triggerCounts = {};

    recent.forEach((ev) => {
      const h = new Date(ev.ts).getHours();
      if (h >= 22 || h < 2) nightCount++;
      if (typeof ev.intensidadeDepois === 'number') {
        diffs.push(ev.intensidadeDepois - ev.intensidadeAntes);
      }
      if (ev.gatilho) {
        triggerCounts[ev.gatilho] = (triggerCounts[ev.gatilho] || 0) + 1;
      }
    });

    const parts = [];
    parts.push('Nos últimos ' + recent.length + ' registros, ' + nightCount + ' aconteceram entre 22h e 2h.');

    if (diffs.length > 0) {
      const avg = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      parts.push('Variação média de intensidade após a travessia: ' + formatVariation(avg) + ' (n = ' + diffs.length + ').');
    }

    let topTrigger = null;
    let topCount = 0;
    Object.keys(triggerCounts).forEach((k) => {
      if (triggerCounts[k] > topCount) {
        topTrigger = k;
        topCount = triggerCounts[k];
      }
    });
    if (topTrigger && topCount >= 2) {
      parts.push('Gatilho mais citado: ' + topTrigger + ' (' + topCount + ' de ' + recent.length + ').');
    }
    return parts.join(' ');
  }

  function renderHojeTab() {
    if (!appState) return;
    const goalCopy = getGoalCopy(appState.goal);
    document.getElementById('hoje-greeting').textContent = getContextualGreeting();
    document.getElementById('hoje-goal-line').textContent = goalCopy.subtitle;

    // Banner pós-uso
    const postUseEl = document.getElementById('post-use-banner');
    if (showPostUsePrompt) {
      postUseEl.classList.remove('hidden');
    } else {
      postUseEl.classList.add('hidden');
    }

    // Resumo enxuto: frase simples com menos de 5 registros
    const summaryArea = document.getElementById('hoje-summary-area');
    summaryArea.textContent = '';

    const uniqueDays = new Set();
    appState.checkins.forEach((c) => uniqueDays.add(c.date));
    appState.urgeEvents.forEach((u) => uniqueDays.add(u.date));
    appState.lapseLogs.forEach((l) => uniqueDays.add(l.date));
    const totalEvents = appState.checkins.length + appState.urgeEvents.length;

    if (totalEvents < 5) {
      const p = document.createElement('p');
      p.className = 'text-muted';
      p.textContent = totalEvents === 0
        ? 'Você ainda não tem registros. Use o botão acima quando a vontade surgir ou faça um check-in no fim do dia.'
        : 'Você tem ' + totalEvents + (totalEvents === 1 ? ' registro salvo' : ' registros salvos') + ' em ' + uniqueDays.size + (uniqueDays.size === 1 ? ' dia.' : ' dias.');
      summaryArea.appendChild(p);
    } else {
      const grid = document.createElement('div');
      grid.className = 'summary-grid';

      const validUrges = appState.urgeEvents.filter((u) => u.desfecho !== 'desconhecido' && u.desfecho !== 'pulado');
      const delayedOrLeft = validUrges.filter((u) => u.desfecho === 'adiei' || u.desfecho === 'sai_da_tela').length;
      const diffs = appState.urgeEvents
        .filter((u) => typeof u.intensidadeDepois === 'number')
        .map((u) => u.intensidadeDepois - u.intensidadeAntes);
      const avgDiff = diffs.length > 0 ? diffs.reduce((a, b) => a + b, 0) / diffs.length : NaN;

      const items = [
        { label: 'Dias com registro', value: String(uniqueDays.size) },
        { label: 'Travessias registradas', value: String(appState.urgeEvents.length) },
        { label: 'Adiei ou saí da tela', value: validUrges.length > 0 ? delayedOrLeft + ' de ' + validUrges.length : '0' },
        { label: 'Variação média (n = ' + diffs.length + ')', value: diffs.length > 0 ? formatVariation(avgDiff) : 'Sem dados' }
      ];

      items.forEach((it) => {
        const cell = document.createElement('div');
        const lbl = document.createElement('span');
        lbl.className = 'summary-item-label';
        lbl.textContent = it.label;
        const val = document.createElement('span');
        val.className = 'summary-item-value';
        val.textContent = it.value;
        cell.appendChild(lbl);
        cell.appendChild(val);
        grid.appendChild(cell);
      });
      summaryArea.appendChild(grid);
    }

    // Síntese semanal breve
    const briefBox = document.getElementById('hoje-weekly-brief');
    if (appState.urgeEvents.length >= 5) {
      document.getElementById('hoje-weekly-brief-text').textContent = computeWeeklyReviewText();
      briefBox.classList.remove('hidden');
    } else {
      briefBox.classList.add('hidden');
    }

    // Check-in de hoje: status e opções adaptadas ao objetivo
    const todayKey = getLocalDateKey();
    const todayDone = appState.checkins.some((c) => c.date === todayKey);
    document.getElementById('checkin-today-status').textContent = todayDone ? 'Registrado hoje' : '';

    const outcomeGroup = document.getElementById('checkin-outcome-group');
    outcomeGroup.textContent = '';
    goalCopy.checkinOutcomes.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-choice';
      btn.dataset.choiceVal = opt.value;
      btn.setAttribute('aria-pressed', checkinDraft.outcome === opt.value ? 'true' : 'false');
      btn.textContent = opt.label;
      outcomeGroup.appendChild(btn);
    });

    evaluateSensitiveWindow();
    updateCheckinSaveButton();
  }

  function updateCheckinSaveButton() {
    const ready = Boolean(
      checkinDraft.sleep &&
      checkinDraft.emotion &&
      checkinDraft.stress !== null &&
      checkinDraft.urge !== null &&
      checkinDraft.outcome
    );
    document.getElementById('btn-save-checkin').disabled = !ready;
  }

  function resetCheckinForm() {
    checkinDraft = { sleep: null, emotion: null, stress: null, urge: null, outcome: null };
    document.querySelectorAll('#checkin-form [data-choice-val]').forEach((b) => {
      b.setAttribute('aria-pressed', 'false');
    });
    document.getElementById('checkin-stress').value = '5';
    document.getElementById('checkin-stress-val').textContent = '—';
    document.getElementById('checkin-urge').value = '5';
    document.getElementById('checkin-urge-val').textContent = '—';
    updateCheckinSaveButton();
  }

  /* ================= RENDERIZAÇÃO: PLANO ================= */
  function renderPlanoTab() {
    if (!appState) return;
    const list = document.getElementById('plans-list');
    list.textContent = '';

    if (appState.plans.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'plain-list-item text-muted';
      empty.textContent = 'Nenhum plano salvo. Crie um abaixo para ter uma ação decidida antes da vontade.';
      list.appendChild(empty);
    } else {
      appState.plans.forEach((p) => {
        const li = document.createElement('li');
        li.className = 'plain-list-item';

        const row = document.createElement('div');
        row.className = 'plain-list-row';

        const content = document.createElement('div');
        content.className = 'plain-list-content';

        const meta = document.createElement('div');
        meta.className = 'btn-group';
        meta.style.marginBottom = '6px';

        const trigTag = document.createElement('span');
        trigTag.className = 'status-tag';
        trigTag.textContent = p.trigger;
        meta.appendChild(trigTag);

        if (!p.active) {
          const sugTag = document.createElement('span');
          sugTag.className = 'status-tag';
          sugTag.textContent = 'Sugestão';
          meta.appendChild(sugTag);
        }

        const txt = document.createElement('p');
        txt.style.marginBottom = '0';
        const bSe = document.createElement('strong');
        bSe.textContent = 'Se ';
        const bEntao = document.createElement('strong');
        bEntao.textContent = ' Então ';
        txt.appendChild(bSe);
        txt.appendChild(document.createTextNode(p.ifText + '.'));
        txt.appendChild(bEntao);
        txt.appendChild(document.createTextNode(p.thenText + '.'));

        content.appendChild(meta);
        content.appendChild(txt);
        row.appendChild(content);
        li.appendChild(row);

        const actions = document.createElement('div');
        actions.className = 'btn-group';

        if (!p.active) {
          const acceptBtn = document.createElement('button');
          acceptBtn.type = 'button';
          acceptBtn.className = 'btn-primary btn-compact';
          acceptBtn.textContent = 'Aceitar plano';
          acceptBtn.dataset.acceptPlanId = p.id;
          actions.appendChild(acceptBtn);
        } else {
          const useBtn = document.createElement('button');
          useBtn.type = 'button';
          useBtn.className = 'btn-outline btn-compact';
          useBtn.textContent = 'Registrar que segui';
          useBtn.dataset.applyPlanId = p.id;
          actions.appendChild(useBtn);
        }

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-ghost btn-compact';
        delBtn.textContent = 'Excluir';
        delBtn.dataset.deletePlanId = p.id;
        actions.appendChild(delBtn);

        li.appendChild(actions);
        list.appendChild(li);
      });
    }

    // Fricção ambiental
    const fList = document.getElementById('friction-list');
    fList.textContent = '';
    const checkedSet = new Set(appState.frictionChecked);
    document.getElementById('friction-counter').textContent = checkedSet.size + ' de ' + FRICTION_ITEMS.length + ' ativos';

    FRICTION_ITEMS.forEach((item) => {
      const active = checkedSet.has(item.id);
      const li = document.createElement('li');
      li.className = 'plain-list-item';

      const topRow = document.createElement('div');
      topRow.className = 'plain-list-row';

      const content = document.createElement('div');
      content.className = 'plain-list-content';

      const lbl = document.createElement('div');
      lbl.className = 'sub-title';
      lbl.textContent = item.label;
      content.appendChild(lbl);

      if (item.hint) {
        const hint = document.createElement('p');
        hint.className = 'text-support';
        hint.style.marginBottom = '0';
        hint.textContent = item.hint;
        content.appendChild(hint);
      }

      topRow.appendChild(content);
      li.appendChild(topRow);

      const actions = document.createElement('div');
      actions.className = 'btn-group';

      if (item.systemAction && item.actionLabel) {
        const sysBtn = document.createElement('button');
        sysBtn.type = 'button';
        sysBtn.className = 'btn-outline btn-compact';
        sysBtn.textContent = item.actionLabel;
        sysBtn.dataset.systemAction = item.systemAction;
        actions.appendChild(sysBtn);
      }

      const toggleItemBtn = document.createElement('button');
      toggleItemBtn.type = 'button';
      toggleItemBtn.className = 'btn-choice btn-compact';
      toggleItemBtn.dataset.frictionId = item.id;
      toggleItemBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      toggleItemBtn.textContent = active ? 'Configurado' : 'Marcar como feito';
      actions.appendChild(toggleItemBtn);

      li.appendChild(actions);
      fList.appendChild(li);
    });

    // Janela sensível
    const sw = appState.sensitiveWindow;
    const toggleBtn = document.getElementById('btn-toggle-window');
    toggleBtn.setAttribute('aria-pressed', sw.enabled ? 'true' : 'false');
    toggleBtn.textContent = sw.enabled ? 'Lembrete ligado' : 'Lembrete desligado';
    document.getElementById('window-start').value = sw.start;
    document.getElementById('window-end').value = sw.end;

    const bridgeStatus = document.getElementById('device-bridge-status');
    if (bridgeStatus) {
      bridgeStatus.textContent = DeviceBridge.isNative()
        ? 'Modo aplicativo nativo ativo: o horário sensível pode agendar notificação local do sistema.'
        : 'Rodando no navegador: os atalhos tentam abrir as configurações do aparelho e o lembrete aparece com o app aberto. Na versão APK, as notificações rodam pelo sistema.';
    }
  }

  /* ================= RENDERIZAÇÃO: REGISTRO (MINI-CURVAS E GRÁFICO 14D) ================= */
  function createMiniCurveSvg(antes, depois) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 120 36');
    svg.setAttribute('class', 'mini-curve-svg');
    svg.setAttribute('role', 'img');

    const hasAfter = typeof depois === 'number';
    const labelText = hasAfter
      ? 'Intensidade antes ' + antes + ' de 10, depois ' + depois + ' de 10'
      : 'Intensidade antes ' + antes + ' de 10, sem intensidade final registrada';
    svg.setAttribute('aria-label', labelText);

    const yFor = (val) => 30 - (val / 10) * 24;
    const y1 = yFor(antes);

    // Linha de referência discreta
    const baseLine = document.createElementNS(ns, 'line');
    baseLine.setAttribute('x1', '8');
    baseLine.setAttribute('y1', '30');
    baseLine.setAttribute('x2', '112');
    baseLine.setAttribute('y2', '30');
    baseLine.setAttribute('stroke', 'var(--linha)');
    baseLine.setAttribute('stroke-width', '1');
    svg.appendChild(baseLine);

    // Cor terracota apenas para intensidade muito alta (>= 8) ou aumento acentuado
    const isHighAlert = (hasAfter && depois >= 8) || (!hasAfter && antes >= 8);
    const strokeColor = isHighAlert ? 'var(--sinal)' : 'var(--acao)';

    if (hasAfter) {
      const y2 = yFor(depois);
      const path = document.createElementNS(ns, 'path');
      const d = 'M 10 ' + y1.toFixed(1) + ' C 45 ' + y1.toFixed(1) + ', 75 ' + y2.toFixed(1) + ', 110 ' + y2.toFixed(1);
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', strokeColor);
      path.setAttribute('stroke-width', '2');
      path.setAttribute('stroke-linecap', 'round');
      svg.appendChild(path);

      const c2 = document.createElementNS(ns, 'circle');
      c2.setAttribute('cx', '110');
      c2.setAttribute('cy', y2.toFixed(1));
      c2.setAttribute('r', '3');
      c2.setAttribute('fill', strokeColor);
      svg.appendChild(c2);
    } else {
      const dashed = document.createElementNS(ns, 'line');
      dashed.setAttribute('x1', '10');
      dashed.setAttribute('y1', y1.toFixed(1));
      dashed.setAttribute('x2', '110');
      dashed.setAttribute('y2', y1.toFixed(1));
      dashed.setAttribute('stroke', 'var(--texto-suave)');
      dashed.setAttribute('stroke-width', '1.5');
      dashed.setAttribute('stroke-dasharray', '4 4');
      svg.appendChild(dashed);
    }

    const c1 = document.createElementNS(ns, 'circle');
    c1.setAttribute('cx', '10');
    c1.setAttribute('cy', y1.toFixed(1));
    c1.setAttribute('r', '3');
    c1.setAttribute('fill', antes >= 8 ? 'var(--sinal)' : 'var(--acao)');
    svg.appendChild(c1);

    return svg;
  }

  function render14CalendarDaysChart() {
    const container = document.getElementById('chart-14d-container');
    container.textContent = '';

    const days = [];
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      days.push(getLocalDateKey(d));
    }

    const byDate = {};
    appState.checkins.forEach((c) => {
      byDate[c.date] = c;
    });

    const hasAny = days.some((dk) => Boolean(byDate[dk]));
    if (!hasAny) {
      const p = document.createElement('p');
      p.className = 'text-muted';
      p.textContent = 'Ainda não há check-ins nos últimos 14 dias.';
      container.appendChild(p);
      return;
    }

    const ns = 'http://www.w3.org/2000/svg';
    const W = 340;
    const H = 150;
    const padL = 26;
    const padR = 10;
    const padT = 12;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('class', 'chart-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Gráfico de vontade e estresse nos últimos 14 dias de calendário, escala de 0 a 10.');

    const xFor = (idx) => padL + (idx / 13) * plotW;
    const yFor = (val) => padT + plotH - (val / 10) * plotH;

    // Linhas horizontais 0, 5, 10
    [0, 5, 10].forEach((tick) => {
      const y = yFor(tick);
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', String(padL));
      line.setAttribute('y1', y.toFixed(1));
      line.setAttribute('x2', String(W - padR));
      line.setAttribute('y2', y.toFixed(1));
      line.setAttribute('stroke', 'var(--linha)');
      line.setAttribute('stroke-width', '1');
      svg.appendChild(line);

      const lbl = document.createElementNS(ns, 'text');
      lbl.setAttribute('x', String(padL - 6));
      lbl.setAttribute('y', (y + 4).toFixed(1));
      lbl.setAttribute('text-anchor', 'end');
      lbl.setAttribute('font-size', '10');
      lbl.setAttribute('fill', 'var(--texto-suave)');
      lbl.textContent = String(tick);
      svg.appendChild(lbl);
    });

    // Rótulos de data no eixo X (início, meio, hoje)
    [0, 6, 13].forEach((idx) => {
      const lbl = document.createElementNS(ns, 'text');
      lbl.setAttribute('x', xFor(idx).toFixed(1));
      lbl.setAttribute('y', String(H - 6));
      lbl.setAttribute('text-anchor', idx === 0 ? 'start' : idx === 13 ? 'end' : 'middle');
      lbl.setAttribute('font-size', '10');
      lbl.setAttribute('fill', 'var(--texto-suave)');
      lbl.textContent = formatDateBr(days[idx]);
      svg.appendChild(lbl);
    });

    // Traçar segmentos apenas entre dias consecutivos (mantendo lacunas visíveis)
    function drawSeries(key, strokeColor, dashed) {
      let dStr = '';
      let penDown = false;
      days.forEach((dk, idx) => {
        const entry = byDate[dk];
        if (!entry) {
          penDown = false;
          return;
        }
        const x = xFor(idx).toFixed(1);
        const y = yFor(entry[key]).toFixed(1);
        dStr += (penDown ? ' L ' : ' M ') + x + ' ' + y;
        penDown = true;
      });
      if (dStr) {
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', dStr.trim());
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', strokeColor);
        path.setAttribute('stroke-width', dashed ? '1.5' : '2');
        if (dashed) path.setAttribute('stroke-dasharray', '3 3');
        svg.appendChild(path);
      }
    }

    drawSeries('stress', 'var(--texto-suave)', true);
    drawSeries('urge', 'var(--acao)', false);

    // Pontos individuais
    days.forEach((dk, idx) => {
      const entry = byDate[dk];
      if (!entry) return;
      const cx = xFor(idx).toFixed(1);

      const sDot = document.createElementNS(ns, 'circle');
      sDot.setAttribute('cx', cx);
      sDot.setAttribute('cy', yFor(entry.stress).toFixed(1));
      sDot.setAttribute('r', '2.5');
      sDot.setAttribute('fill', 'var(--texto-suave)');
      svg.appendChild(sDot);

      const uDot = document.createElementNS(ns, 'circle');
      uDot.setAttribute('cx', cx);
      uDot.setAttribute('cy', yFor(entry.urge).toFixed(1));
      uDot.setAttribute('r', '3.5');
      uDot.setAttribute('fill', entry.urge >= 8 ? 'var(--sinal)' : 'var(--acao)');
      svg.appendChild(uDot);
    });

    container.appendChild(svg);
  }

  function outcomeLabel(code) {
    switch (code) {
      case 'adiei': return 'Adiei';
      case 'sai_da_tela': return 'Saí da tela';
      case 'usei': return 'Usei e quis entender';
      case 'mais_3_min': return 'Continuei mais 3 min';
      case 'pulado': return 'Registro pulado';
      default: return 'Desconhecido';
    }
  }

  function renderRegistroTab() {
    if (!appState) return;
    document.getElementById('registro-weekly-text').textContent = computeWeeklyReviewText();
    document.getElementById('review-24h-title').textContent = getGoalCopy(appState.goal).reviewTitle;

    render14CalendarDaysChart();

    // Travessias registradas com mini-curvas SVG
    const urgeList = document.getElementById('urge-history-list');
    urgeList.textContent = '';
    const urges = appState.urgeEvents.slice().sort((a, b) => b.ts - a.ts);
    document.getElementById('urge-count-label').textContent = urges.length + (urges.length === 1 ? ' registro' : ' registros');

    if (urges.length === 0) {
      const li = document.createElement('li');
      li.className = 'plain-list-item text-muted';
      li.textContent = 'Nenhuma travessia registrada ainda.';
      urgeList.appendChild(li);
    } else {
      urges.slice(0, 30).forEach((u) => {
        const li = document.createElement('li');
        li.className = 'plain-list-item';

        const row = document.createElement('div');
        row.className = 'plain-list-row';

        const info = document.createElement('div');
        info.className = 'plain-list-content';

        const head = document.createElement('div');
        head.className = 'sub-title tabular';
        head.textContent = formatDateBr(u.date) + ' às ' + formatTimeBr(u.ts) + ' — ' + outcomeLabel(u.desfecho);
        info.appendChild(head);

        const curveWrap = document.createElement('div');
        curveWrap.className = 'mini-curve-wrap';
        curveWrap.appendChild(createMiniCurveSvg(u.intensidadeAntes, u.intensidadeDepois));

        const desc = document.createElement('div');
        desc.className = 'text-support tabular';
        const diffText = typeof u.intensidadeDepois === 'number'
          ? 'Antes ' + u.intensidadeAntes + ' -> Depois ' + u.intensidadeDepois
          : 'Antes ' + u.intensidadeAntes + ' (sem registro final)';
        const metaParts = [diffText];
        if (u.gatilho) metaParts.push(u.gatilho);
        if (u.respiracaoSeg > 0) metaParts.push(u.respiracaoSeg + 's de respiração');
        desc.textContent = metaParts.join(' | ');
        curveWrap.appendChild(desc);

        info.appendChild(curveWrap);
        row.appendChild(info);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-ghost btn-compact';
        delBtn.textContent = 'Excluir';
        delBtn.dataset.deleteUrgeId = u.id;
        row.appendChild(delBtn);

        li.appendChild(row);
        urgeList.appendChild(li);
      });
    }

    // Check-ins diários
    const cList = document.getElementById('checkin-history-list');
    cList.textContent = '';
    const checkins = appState.checkins.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    if (checkins.length === 0) {
      const li = document.createElement('li');
      li.className = 'plain-list-item text-muted';
      li.textContent = 'Nenhum check-in registrado.';
      cList.appendChild(li);
    } else {
      checkins.slice(0, 30).forEach((c) => {
        const li = document.createElement('li');
        li.className = 'plain-list-item';
        const row = document.createElement('div');
        row.className = 'plain-list-row';

        const info = document.createElement('div');
        info.className = 'plain-list-content';
        const title = document.createElement('div');
        title.className = 'sub-title tabular';
        title.textContent = formatDateBr(c.date) + ' (' + c.outcome + ')';
        const meta = document.createElement('div');
        meta.className = 'text-support tabular';
        meta.textContent = 'Sono: ' + c.sleep + ' | Estado: ' + c.emotion + ' | Estresse: ' + c.stress + '/10 | Vontade: ' + c.urge + '/10';
        info.appendChild(title);
        info.appendChild(meta);
        row.appendChild(info);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-ghost btn-compact';
        delBtn.textContent = 'Excluir';
        delBtn.dataset.deleteCheckinId = c.id;
        row.appendChild(delBtn);

        li.appendChild(row);
        cList.appendChild(li);
      });
    }

    // Revisões de 24h
    const lList = document.getElementById('lapse-history-list');
    lList.textContent = '';
    const lapses = appState.lapseLogs.slice().sort((a, b) => b.ts - a.ts);
    if (lapses.length === 0) {
      const li = document.createElement('li');
      li.className = 'plain-list-item text-muted';
      li.textContent = 'Nenhuma revisão de 24h salva.';
      lList.appendChild(li);
    } else {
      lapses.slice(0, 20).forEach((l) => {
        const li = document.createElement('li');
        li.className = 'plain-list-item';
        const row = document.createElement('div');
        row.className = 'plain-list-row';

        const info = document.createElement('div');
        info.className = 'plain-list-content';
        const title = document.createElement('div');
        title.className = 'sub-title tabular';
        title.textContent = formatDateBr(l.date) + ' (' + l.trigger + ')';
        const details = document.createElement('div');
        details.className = 'text-support';
        const parts = [];
        if (l.barrier) parts.push('Barreira: ' + l.barrier);
        if (l.thought) parts.push('Pensamento: ' + l.thought);
        if (l.adjustment) parts.push('Ajuste: ' + l.adjustment);
        details.textContent = parts.join(' | ');
        info.appendChild(title);
        info.appendChild(details);
        row.appendChild(info);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-ghost btn-compact';
        delBtn.textContent = 'Excluir';
        delBtn.dataset.deleteLapseId = l.id;
        row.appendChild(delBtn);

        li.appendChild(row);
        lList.appendChild(li);
      });
    }

    // Histórico de planos aplicados
    const aList = document.getElementById('plan-activations-list');
    aList.textContent = '';
    const acts = appState.planActivations.slice().sort((a, b) => b.ts - a.ts);
    if (acts.length === 0) {
      const li = document.createElement('li');
      li.className = 'plain-list-item text-muted';
      li.textContent = 'Nenhum plano marcado como seguido ainda.';
      aList.appendChild(li);
    } else {
      acts.slice(0, 20).forEach((a) => {
        const li = document.createElement('li');
        li.className = 'plain-list-item';
        const row = document.createElement('div');
        row.className = 'plain-list-row';

        const info = document.createElement('div');
        info.className = 'plain-list-content';
        const title = document.createElement('div');
        title.className = 'sub-title tabular';
        title.textContent = formatDateBr(a.date) + ' às ' + formatTimeBr(a.ts);
        const desc = document.createElement('div');
        desc.className = 'text-support';
        desc.textContent = a.planoResumo;
        info.appendChild(title);
        info.appendChild(desc);
        row.appendChild(info);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-ghost btn-compact';
        delBtn.textContent = 'Excluir';
        delBtn.dataset.deleteActivationId = a.id;
        row.appendChild(delBtn);

        li.appendChild(row);
        aList.appendChild(li);
      });
    }
  }

  /* ================= RENDERIZAÇÃO: MAIS ================= */
  function renderMaisTab() {
    if (!appState) return;

    // Status do PIN
    const pinTag = document.getElementById('pin-status-tag');
    const removePinBtn = document.getElementById('btn-remove-pin');
    const savePinBtn = document.getElementById('btn-save-pin');
    if (isPinProtected) {
      pinTag.textContent = 'Ativado';
      removePinBtn.classList.remove('hidden');
      savePinBtn.textContent = 'Alterar bloqueio';
      document.getElementById('btn-lock-now').classList.remove('hidden');
    } else {
      pinTag.textContent = 'Desativado';
      removePinBtn.classList.add('hidden');
      savePinBtn.textContent = 'Ativar bloqueio';
      document.getElementById('btn-lock-now').classList.add('hidden');
    }

    // Objetivo
    document.querySelectorAll('[data-goal-val]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.goalVal === appState.goal ? 'true' : 'false');
    });

    // Leituras curtas
    const lCards = document.getElementById('learn-cards-list');
    if (lCards.childElementCount === 0) {
      LEARN_CARDS.forEach((c) => {
        const li = document.createElement('li');
        li.className = 'plain-list-item';
        const h = document.createElement('strong');
        h.textContent = c.title;
        const p = document.createElement('p');
        p.className = 'text-muted';
        p.textContent = c.body;
        li.appendChild(h);
        li.appendChild(p);
        lCards.appendChild(li);
      });
    }

    // Histórico Querer vs. Gostar
    const wlList = document.getElementById('wl-history-list');
    wlList.textContent = '';
    const wls = appState.wantLikeLogs.slice().sort((a, b) => b.ts - a.ts);
    wls.slice(0, 10).forEach((w) => {
      const li = document.createElement('li');
      li.className = 'plain-list-item';
      const row = document.createElement('div');
      row.className = 'plain-list-row';
      const txt = document.createElement('span');
      txt.className = 'text-support tabular';
      txt.textContent = formatDateBr(w.date) + ' | Querer: ' + w.want + '/10 | Gostar: ' + w.like + '/10';
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn-ghost btn-compact';
      del.textContent = 'Excluir';
      del.dataset.deleteWlId = w.id;
      row.appendChild(txt);
      row.appendChild(del);
      li.appendChild(row);
      wlList.appendChild(li);
    });

    // Triagem educativa (6 perguntas)
    const tContainer = document.getElementById('triage-questions-container');
    if (tContainer.childElementCount === 0) {
      const options = [
        { val: 0, label: 'Nunca ou raramente' },
        { val: 1, label: 'Às vezes' },
        { val: 2, label: 'Frequentemente' }
      ];
      TRIAGE_QUESTIONS.forEach((q, idx) => {
        const block = document.createElement('div');
        block.className = 'field';
        block.style.paddingTop = '10px';
        block.style.borderTop = idx > 0 ? '1px solid var(--linha)' : 'none';

        const lbl = document.createElement('span');
        lbl.className = 'field-label';
        lbl.id = 'lbl-triage-' + q.id;
        lbl.textContent = (idx + 1) + '. ' + q.text;
        block.appendChild(lbl);

        const grp = document.createElement('div');
        grp.className = 'btn-group';
        grp.setAttribute('role', 'group');
        grp.setAttribute('aria-labelledby', lbl.id);

        options.forEach((opt) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn-choice btn-compact';
          b.dataset.triageQ = q.id;
          b.dataset.triageVal = String(opt.val);
          b.setAttribute('aria-pressed', 'false');
          b.textContent = opt.label;
          grp.appendChild(b);
        });
        block.appendChild(grp);
        tContainer.appendChild(block);
      });
    }
  }

  function evaluateTriageEducational() {
    const allAnswered = TRIAGE_QUESTIONS.every((q) => triageAnswers[q.id] !== undefined);
    if (!allAnswered) return;

    const q1 = triageAnswers.q1;
    const q2 = triageAnswers.q2;
    const q3 = triageAnswers.q3;
    const q4 = triageAnswers.q4;
    const q5 = triageAnswers.q5;
    const q6 = triageAnswers.q6;

    const anyFrequentCore = q1 === 2 || q2 === 2 || q3 === 2 || q4 === 2;
    const coreSum = q1 + q2 + q3 + q4;

    const box = document.getElementById('triage-result-box');
    const title = document.getElementById('triage-result-title');
    const text = document.getElementById('triage-result-text');

    if (anyFrequentCore || coreSum >= 4) {
      title.textContent = 'O que suas respostas sugerem observar: sinais importantes de perda de controle ou prejuízo';
      text.textContent = 'Suas respostas indicam dificuldade frequente de controle ou impacto no dia a dia. Considere procurar avaliação com um psicólogo (CRP) ou psiquiatra (CRM). Os canais públicos e gratuitos estão listados logo abaixo em Apoio profissional.';
    } else if (q5 >= 1 && coreSum <= 2) {
      title.textContent = 'O que suas respostas sugerem observar: peso relevante de conflito com valores';
      text.textContent = 'Suas respostas apontam sofrimento ligado ao choque com valores pessoais, com poucos sinais de perda de controle persistente. Clarificar valores e observar pensamentos sem autocrítica extrema podem ajudar algumas pessoas, principalmente quando praticadas com regularidade.';
    } else if (q6 >= 1) {
      title.textContent = 'O que suas respostas sugerem observar: uso ligado a alívio emocional';
      text.textContent = 'Suas respostas indicam uso associado a estresse, cansaço, tédio ou solidão. Preparar planos Se-Então e ações fora da tela podem ajudar algumas pessoas, principalmente quando praticadas com regularidade.';
    } else {
      title.textContent = 'O que suas respostas sugerem observar';
      text.textContent = 'Suas respostas marcaram poucos sinais nesta síntese simples, que não substitui avaliação. Se o tema ainda gera incômodo ou sofrimento, conversar com um profissional de saúde continua sendo uma opção válida.';
    }
    box.classList.remove('hidden');
  }

  /* ================= FLUXO "ESTOU COM VONTADE AGORA" ================= */
  async function requestScreenWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      urgeFlow.wakeLockSentinel = await navigator.wakeLock.request('screen');
    } catch (_) {
      urgeFlow.wakeLockSentinel = null;
    }
  }

  function releaseScreenWakeLock() {
    if (urgeFlow.wakeLockSentinel) {
      urgeFlow.wakeLockSentinel.release().catch(() => {});
      urgeFlow.wakeLockSentinel = null;
    }
  }

  function playGentleTone(freq) {
    if (!urgeFlow.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!urgeFlow.audioCtx) urgeFlow.audioCtx = new AudioCtx();
      if (urgeFlow.audioCtx.state === 'suspended') {
        urgeFlow.audioCtx.resume().catch(() => {});
      }
      const osc = urgeFlow.audioCtx.createOscillator();
      const gain = urgeFlow.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, urgeFlow.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.05, urgeFlow.audioCtx.currentTime + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, urgeFlow.audioCtx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(urgeFlow.audioCtx.destination);
      osc.start();
      osc.stop(urgeFlow.audioCtx.currentTime + 0.5);
    } catch (_) {}
  }

  function setUrgeStep(stepNum) {
    urgeFlow.step = stepNum;
    document.getElementById('urge-step-indicator').textContent = 'Passo ' + stepNum + ' de 4';
    [1, 2, 3, 4].forEach((n) => {
      const el = document.getElementById('urge-step-' + n);
      if (n === stepNum) el.classList.remove('hidden');
      else el.classList.add('hidden');
    });

    if (stepNum === 2) {
      startUrgeTimer();
    } else {
      stopUrgeTimerLoops();
      releaseScreenWakeLock();
    }

    if (stepNum === 3) {
      renderUrgeStep3Plan();
    }
  }

  function openUrgeFlow(options) {
    const opts = options || {};
    urgeFlow.active = true;
    urgeFlow.withoutUnlock = Boolean(opts.withoutUnlock);
    urgeFlow.intensityBefore = typeof opts.presetBefore === 'number' ? opts.presetBefore : null;
    urgeFlow.intensityAfter = null;
    urgeFlow.trigger = null;
    urgeFlow.outcome = null;
    urgeFlow.matchedPlanId = null;
    urgeFlow.isPaused = false;
    urgeFlow.remainingSec = URGE_DURATION_SEC;
    urgeFlow.breathElapsedSec = 0;
    urgeFlow.lastAnnouncedBucket = null;
    urgeFlow.lastPhase = null;

    // Reset controles passo 1
    const beforeSlider = document.getElementById('urge-intensity-before');
    beforeSlider.value = urgeFlow.intensityBefore !== null ? String(urgeFlow.intensityBefore) : '5';
    document.getElementById('urge-intensity-before-val').textContent = urgeFlow.intensityBefore !== null ? urgeFlow.intensityBefore + '/10' : '—';
    document.getElementById('btn-urge-to-2').disabled = urgeFlow.intensityBefore === null;

    // Reset passo 3 e 4
    document.querySelectorAll('[data-urge-trigger]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    document.getElementById('urge-plan-suggestion-box').classList.add('hidden');

    document.getElementById('urge-intensity-after').value = '5';
    document.getElementById('urge-intensity-after-val').textContent = '—';
    document.querySelectorAll('[data-urge-outcome]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    document.getElementById('btn-urge-save').disabled = true;

    openDialog('urge-flow-modal', { allowEscape: true });
    if (typeof opts.presetBefore === 'number') {
      setUrgeStep(2);
    } else {
      setUrgeStep(1);
    }
  }

  function stopUrgeTimerLoops() {
    if (urgeFlow.timerIntervalId) {
      clearInterval(urgeFlow.timerIntervalId);
      urgeFlow.timerIntervalId = null;
    }
    if (urgeFlow.waveRafId) {
      cancelAnimationFrame(urgeFlow.waveRafId);
      urgeFlow.waveRafId = null;
    }
  }

  function updateUrgeCountdownDisplay() {
    const mins = Math.floor(urgeFlow.remainingSec / 60);
    const secs = urgeFlow.remainingSec % 60;
    const formatted = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
    document.getElementById('urge-timer-text').textContent = formatted;

    // Anúncio acessível a cada 30 segundos e no fim
    const bucket = Math.floor(urgeFlow.remainingSec / 30);
    if (urgeFlow.remainingSec === 0) {
      document.getElementById('urge-timer-sr').textContent = 'Tempo de 3 minutos concluído.';
    } else if (urgeFlow.remainingSec % 30 === 0 && urgeFlow.lastAnnouncedBucket !== bucket) {
      urgeFlow.lastAnnouncedBucket = bucket;
      document.getElementById('urge-timer-sr').textContent = 'Restam ' + mins + ' minutos e ' + secs + ' segundos.';
    }
  }

  function animateBreathingWave(nowMs) {
    if (!urgeFlow.active || urgeFlow.step !== 2 || urgeFlow.isPaused) return;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cycleMs = 10000; // 4s inspire + 6s expire
    const elapsed = (nowMs - urgeFlow.waveStartMs) % cycleMs;
    const isInhale = elapsed < 4000;
    const cueEl = document.getElementById('urge-breath-cue');
    const phase = isInhale ? 'in' : 'out';

    if (urgeFlow.lastPhase !== phase) {
      urgeFlow.lastPhase = phase;
      cueEl.textContent = isInhale ? 'Inspire (4s)' : 'Expire (6s)';
      playGentleTone(isInhale ? 330 : 262);
    }

    const pathEl = document.getElementById('urge-wave-path');
    if (pathEl) {
      let amp = 0;
      if (reduced) {
        amp = isInhale ? -18 : 14;
      } else if (isInhale) {
        const p = elapsed / 4000;
        const smooth = 0.5 - 0.5 * Math.cos(p * Math.PI);
        amp = 22 - smooth * 44; // sobe suavemente de +22 para -22
      } else {
        const p = (elapsed - 4000) / 6000;
        const smooth = 0.5 - 0.5 * Math.cos(p * Math.PI);
        amp = -22 + smooth * 44; // desce suavemente de -22 para +22
      }
      const cy1 = (48 + amp).toFixed(1);
      const cy2 = (48 - amp * 0.5).toFixed(1);
      pathEl.setAttribute('d', 'M 0 48 Q 80 ' + cy1 + ' 160 48 T 320 48');
      pathEl.setAttribute('stroke-opacity', isInhale ? '1' : '0.72');
      void cy2;
    }

    urgeFlow.waveRafId = requestAnimationFrame(animateBreathingWave);
  }

  function startUrgeTimer() {
    stopUrgeTimerLoops();
    urgeFlow.isPaused = false;
    urgeFlow.endAt = Date.now() + urgeFlow.remainingSec * 1000;
    urgeFlow.lastTickMs = Date.now();
    urgeFlow.waveStartMs = performance.now();
    document.getElementById('btn-urge-pause').textContent = 'Pausar';

    updateUrgeCountdownDisplay();
    requestScreenWakeLock();

    urgeFlow.timerIntervalId = setInterval(() => {
      if (urgeFlow.isPaused) return;
      const now = Date.now();
      const deltaSec = Math.max(0, (now - urgeFlow.lastTickMs) / 1000);
      urgeFlow.breathElapsedSec += Math.min(deltaSec, 5);
      urgeFlow.lastTickMs = now;

      const rem = Math.max(0, Math.ceil((urgeFlow.endAt - now) / 1000));
      urgeFlow.remainingSec = rem;
      updateUrgeCountdownDisplay();

      if (rem <= 0) {
        stopUrgeTimerLoops();
        playGentleTone(392);
        document.getElementById('urge-breath-cue').textContent = '3 minutos concluídos';
      }
    }, 500);

    urgeFlow.waveRafId = requestAnimationFrame(animateBreathingWave);
  }

  function toggleUrgePause() {
    if (urgeFlow.step !== 2) return;
    if (urgeFlow.isPaused) {
      urgeFlow.isPaused = false;
      urgeFlow.endAt = Date.now() + urgeFlow.remainingSec * 1000;
      urgeFlow.lastTickMs = Date.now();
      urgeFlow.waveStartMs = performance.now();
      document.getElementById('btn-urge-pause').textContent = 'Pausar';
      urgeFlow.waveRafId = requestAnimationFrame(animateBreathingWave);
    } else {
      urgeFlow.isPaused = true;
      document.getElementById('btn-urge-pause').textContent = 'Retomar';
      if (urgeFlow.waveRafId) {
        cancelAnimationFrame(urgeFlow.waveRafId);
        urgeFlow.waveRafId = null;
      }
    }
  }

  function renderUrgeStep3Plan() {
    const box = document.getElementById('urge-plan-suggestion-box');
    const lbl = document.getElementById('urge-plan-label');
    const txt = document.getElementById('urge-plan-text');
    const act = document.getElementById('urge-offscreen-action');
    const acceptBtn = document.getElementById('btn-accept-urge-suggestion');

    const trig = urgeFlow.trigger || 'Outro';
    act.textContent = 'Ação fora da tela: ' + (OFFSCREEN_ACTIONS[trig] || OFFSCREEN_ACTIONS['Outro']);

    // Nunca exibir planos pessoais se o app estiver bloqueado sem PIN
    if (urgeFlow.withoutUnlock || !isUnlocked || !appState) {
      lbl.textContent = 'Ação fora da tela';
      txt.textContent = 'Seus planos pessoais ficam ocultos enquanto o aplicativo estiver bloqueado.';
      acceptBtn.classList.add('hidden');
      box.classList.remove('hidden');
      return;
    }

    const plan = findBestPlanForTrigger(trig);
    if (!plan) {
      lbl.textContent = 'Ação fora da tela';
      txt.textContent = 'Você ainda não preparou um plano Se-Então para este gatilho.';
      acceptBtn.classList.add('hidden');
      box.classList.remove('hidden');
      return;
    }

    urgeFlow.matchedPlanId = plan.id;
    if (plan.active) {
      lbl.textContent = 'Seu plano preparado';
      acceptBtn.classList.add('hidden');
    } else {
      lbl.textContent = 'Sugestão (ainda não é sua regra)';
      acceptBtn.classList.remove('hidden');
      acceptBtn.dataset.acceptPlanId = plan.id;
    }
    txt.textContent = 'Se ' + plan.ifText + ', então ' + plan.thenText + '.';
    box.classList.remove('hidden');
  }

  function handleUrgeTriggerSelection(triggerVal) {
    urgeFlow.trigger = normalizeTrigger(triggerVal);
    document.querySelectorAll('[data-urge-trigger]').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.urgeTrigger === urgeFlow.trigger ? 'true' : 'false');
    });
    renderUrgeStep3Plan();
  }

  function updateUrgeSaveButton() {
    const ready = urgeFlow.intensityAfter !== null && Boolean(urgeFlow.outcome);
    document.getElementById('btn-urge-save').disabled = !ready;
  }

  function saveUrgeEventRecord(skipped) {
    const nowTs = Date.now();
    const record = {
      id: makeId('urg'),
      ts: nowTs,
      date: getLocalDateKey(new Date(nowTs)),
      intensidadeAntes: urgeFlow.intensityBefore !== null ? urgeFlow.intensityBefore : 5,
      intensidadeDepois: skipped ? null : urgeFlow.intensityAfter,
      gatilho: urgeFlow.trigger,
      planoId: urgeFlow.withoutUnlock ? null : urgeFlow.matchedPlanId,
      desfecho: skipped ? 'pulado' : normalizeOutcomeCode(urgeFlow.outcome),
      respiracaoSeg: Math.round(urgeFlow.breathElapsedSec),
      completouTimer: urgeFlow.remainingSec === 0
    };

    if (urgeFlow.withoutUnlock || !isUnlocked || !appState) {
      pendingUrgeEvents.push(record);
    } else {
      appState.urgeEvents.push(record);
      persistState();
    }

    if (!skipped && urgeFlow.outcome === 'mais_3_min') {
      const nextBefore = typeof urgeFlow.intensityAfter === 'number' ? urgeFlow.intensityAfter : urgeFlow.intensityBefore;
      showToast('Rodada registrada. Iniciando mais 3 minutos.');
      urgeFlow.intensityBefore = nextBefore;
      urgeFlow.intensityAfter = null;
      urgeFlow.outcome = null;
      urgeFlow.remainingSec = URGE_DURATION_SEC;
      urgeFlow.breathElapsedSec = 0;
      document.getElementById('urge-intensity-after').value = '5';
      document.getElementById('urge-intensity-after-val').textContent = '—';
      document.querySelectorAll('[data-urge-outcome]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      document.getElementById('btn-urge-save').disabled = true;
      setUrgeStep(2);
      return;
    }

    if (!skipped && urgeFlow.outcome === 'usei' && isUnlocked) {
      showPostUsePrompt = true;
    }

    finalizeUrgeFlow();
    if (isUnlocked && appState) {
      renderAllViews();
    }
    showToast(
      skipped
        ? 'Travessia encerrada.'
        : 'Registrado. Você observou o momento e escolheu o próximo passo.'
    );
  }

  function skipUrgeRegistration() {
    saveUrgeEventRecord(true);
  }

  function finalizeUrgeFlow() {
    stopUrgeTimerLoops();
    releaseScreenWakeLock();
    urgeFlow.active = false;
    closeDialog('urge-flow-modal');
  }

  /* ================= BACKUP E IMPORTAÇÃO ================= */
  function exportBackupJson() {
    if (!appState) return;
    const payload = JSON.stringify(appState, null, 2);
    downloadTextFile('retomando-backup-' + getLocalDateKey() + '.json', payload);
    showToast('Backup exportado em texto aberto.');
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let parsed;
      try {
        parsed = JSON.parse(String(reader.result || ''));
      } catch (_) {
        showToast('Arquivo JSON inválido.');
        return;
      }
      const res = validateAndNormalizeState(parsed, 'strict');
      if (!res.ok) {
        showToast(res.error || 'O arquivo não passou na validação.');
        return;
      }
      openConfirm({
        title: 'Substituir registros atuais?',
        message: 'Importar este backup vai substituir todos os registros salvos neste navegador.',
        okLabel: 'Importar e substituir',
        offerExport: true,
        onConfirm: () => {
          loadFailed = false;
          document.getElementById('recovery-banner').classList.add('hidden');
          appState = res.state;
          persistState();
          renderAllViews();
          showToast('Backup importado com sucesso.');
        }
      });
    };
    reader.readAsText(file);
  }

  /* ================= INICIALIZAÇÃO E RENDER GERAL ================= */
  function renderAllViews() {
    renderHojeTab();
    renderPlanoTab();
    renderRegistroTab();
    renderMaisTab();
  }

  function attachPendingUrgeEvents() {
    if (!appState || pendingUrgeEvents.length === 0) return;
    const count = pendingUrgeEvents.length;
    pendingUrgeEvents.forEach((ev) => appState.urgeEvents.push(ev));
    pendingUrgeEvents = [];
    persistState();
    showToast(count + (count === 1 ? ' travessia feita antes do desbloqueio foi anexada.' : ' travessias feitas antes do desbloqueio foram anexadas.'));
  }

  function startAppAfterUnlock() {
    isUnlocked = true;
    attachPendingUrgeEvents();
    renderAllViews();

    // N4: cria intervalo da janela sensível uma única vez
    if (!sensitiveWindowIntervalId) {
      sensitiveWindowIntervalId = setInterval(evaluateSensitiveWindow, 60000);
    }

    if (appState && !appState.onboardingDone && !loadFailed) {
      openOnboardingModal();
    }

    // Suporte a abertura direta via ?modo=impulso
    const params = new URLSearchParams(window.location.search);
    if (params.get('modo') === 'impulso') {
      openUrgeFlow({ withoutUnlock: false });
    }
  }

  function openOnboardingModal() {
    onboardingDraft = { goal: null, windowEnabled: false };
    document.getElementById('onboarding-step-label').textContent = 'Passo 1 de 3';
    document.getElementById('onboarding-step-1').classList.remove('hidden');
    document.getElementById('onboarding-step-2').classList.add('hidden');
    document.getElementById('onboarding-step-3').classList.add('hidden');
    document.querySelectorAll('[data-ob-goal]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    document.getElementById('btn-ob-next-1').disabled = true;
    document.getElementById('btn-ob-window-toggle').setAttribute('aria-pressed', 'false');
    document.getElementById('btn-ob-window-toggle').textContent = 'Deixar desligado por enquanto';
    document.getElementById('ob-window-times').classList.add('hidden');
    openDialog('onboarding-modal', { allowEscape: false });
  }

  function bindEvents() {
    document.addEventListener('keydown', handleGlobalKeydown);

    // Visibilidade: auto-lock após 3 min oculto e re-aquisição de Wake Lock
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        scheduleAutoLock();
      } else {
        if (autoLockTimerId) {
          clearTimeout(autoLockTimerId);
          autoLockTimerId = null;
        }
        if (urgeFlow.active && urgeFlow.step === 2 && !urgeFlow.isPaused) {
          requestScreenWakeLock();
        }
      }
    });

    // Mudança de tema do sistema
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) {
        mq.addEventListener('change', () => {
          if (getStoredTheme() === 'auto') updateThemeColorMeta('auto');
        });
      }
    }

    // Navegação inferior
    document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.navTab));
    });

    // Botões de topo
    document.getElementById('btn-lock-now').addEventListener('click', () => lockSessionNow());
    document.getElementById('btn-quick-exit').addEventListener('click', () => {
      window.location.replace('https://www.google.com');
    });

    // Botões principais de impulso
    document.getElementById('btn-urge-main').addEventListener('click', () => openUrgeFlow({ withoutUnlock: false }));
    document.getElementById('btn-urge-floating').addEventListener('click', () => openUrgeFlow({ withoutUnlock: false }));

    // Banner pós-uso
    document.getElementById('btn-open-24h-from-hoje').addEventListener('click', () => {
      showPostUsePrompt = false;
      renderHojeTab();
      switchTab('registro');
      const target = document.getElementById('review-24h-section');
      if (target) target.scrollIntoView({ behavior: 'auto' });
    });
    document.getElementById('btn-dismiss-post-use').addEventListener('click', () => {
      showPostUsePrompt = false;
      renderHojeTab();
    });

    // Recuperação de dados corrompidos e descartados
    document.getElementById('btn-download-corrupted').addEventListener('click', () => {
      if (corruptedRawMemory) {
        downloadTextFile('retomando-dados-antigos-' + getLocalDateKey() + '.json', corruptedRawMemory);
      }
    });
    document.getElementById('btn-recovery-import').addEventListener('click', () => {
      document.getElementById('import-file-input').click();
    });
    document.getElementById('btn-recovery-reset').addEventListener('click', () => {
      openConfirm({
        title: 'Começar do zero?',
        message: 'Isso vai apagar todas as chaves locais do aplicativo e iniciar um registro vazio.',
        okLabel: 'Começar do zero',
        offerExport: false,
        onConfirm: () => {
          wipeAllAppStorageKeys();
          loadFailed = false;
          isPinProtected = false;
          sessionCryptoKey = null;
          sessionSaltB64 = null;
          document.getElementById('recovery-banner').classList.add('hidden');
          appState = getDefaultState();
          persistState();
          startAppAfterUnlock();
          showToast('Registros reiniciados.');
        }
      });
    });

    document.getElementById('btn-download-discarded').addEventListener('click', () => {
      if (discardedRawMemory) {
        downloadTextFile('retomando-copia-bruta-' + getLocalDateKey() + '.json', discardedRawMemory);
      }
    });
    document.getElementById('btn-dismiss-discarded').addEventListener('click', () => {
      discardedRawMemory = null;
      document.getElementById('discarded-banner').classList.add('hidden');
    });

    // Check-in diário: grupos de escolha (delegação)
    document.getElementById('checkin-form').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-choice-val]');
      if (!btn) return;
      const group = btn.closest('[data-choice-group]');
      if (!group) return;
      const key = group.dataset.choiceGroup;
      const val = btn.dataset.choiceVal;
      checkinDraft[key] = val;
      group.querySelectorAll('[data-choice-val]').forEach((b) => {
        b.setAttribute('aria-pressed', b.dataset.choiceVal === val ? 'true' : 'false');
      });
      updateCheckinSaveButton();
    });

    // Sliders (apenas input/change, sem pointerdown) + botão Marcar 5
    function bindSlider(inputId, readoutId, onValue) {
      const el = document.getElementById(inputId);
      const readout = document.getElementById(readoutId);
      const handle = () => {
        const v = Number(el.value);
        readout.textContent = v + '/10';
        onValue(v);
      };
      el.addEventListener('input', handle);
      el.addEventListener('change', handle);
    }

    bindSlider('checkin-stress', 'checkin-stress-val', (v) => {
      checkinDraft.stress = v;
      updateCheckinSaveButton();
    });
    bindSlider('checkin-urge', 'checkin-urge-val', (v) => {
      checkinDraft.urge = v;
      updateCheckinSaveButton();
    });
    bindSlider('urge-intensity-before', 'urge-intensity-before-val', (v) => {
      urgeFlow.intensityBefore = v;
      document.getElementById('btn-urge-to-2').disabled = false;
    });
    bindSlider('urge-intensity-after', 'urge-intensity-after-val', (v) => {
      urgeFlow.intensityAfter = v;
      updateUrgeSaveButton();
    });
    bindSlider('wl-want', 'wl-want-val', (v) => {
      wantLikeDraft.want = v;
      document.getElementById('btn-save-wl').disabled = !(wantLikeDraft.want !== null && wantLikeDraft.like !== null);
    });
    bindSlider('wl-like', 'wl-like-val', (v) => {
      wantLikeDraft.like = v;
      document.getElementById('btn-save-wl').disabled = !(wantLikeDraft.want !== null && wantLikeDraft.like !== null);
    });

    document.addEventListener('click', (e) => {
      const fiveBtn = e.target.closest('[data-set-five]');
      if (!fiveBtn) return;
      const targetId = fiveBtn.dataset.setFive;
      const slider = document.getElementById(targetId);
      if (!slider) return;
      slider.value = '5';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // Salvar check-in
    document.getElementById('checkin-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!appState) return;
      if (!checkinDraft.sleep || !checkinDraft.emotion || checkinDraft.stress === null || checkinDraft.urge === null || !checkinDraft.outcome) {
        return;
      }
      const todayKey = getLocalDateKey();
      const existingIdx = appState.checkins.findIndex((c) => c.date === todayKey);
      const entry = {
        id: existingIdx !== -1 ? appState.checkins[existingIdx].id : makeId('chk'),
        ts: Date.now(),
        date: todayKey,
        sleep: checkinDraft.sleep,
        emotion: checkinDraft.emotion,
        stress: checkinDraft.stress,
        urge: checkinDraft.urge,
        outcome: checkinDraft.outcome
      };
      if (existingIdx !== -1) {
        appState.checkins[existingIdx] = entry;
      } else {
        appState.checkins.push(entry);
      }

      const emo = checkinDraft.emotion;
      const actionText = OFFSCREEN_ACTIONS[emo] || 'Mantenha seu ambiente simples e reserve uma pausa fora da tela hoje.';
      document.getElementById('checkin-action-text').textContent = actionText;
      document.getElementById('checkin-action-suggestion').classList.remove('hidden');

      resetCheckinForm();
      persistState();
      renderAllViews();
      showToast(existingIdx !== -1 ? 'Check-in de hoje atualizado.' : 'Check-in salvo.');
    });

    // Criar novo plano Se-Então
    document.getElementById('plan-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!appState) return;
      const trigger = normalizeTrigger(document.getElementById('plan-trigger-select').value);
      const ifText = cleanStr(document.getElementById('plan-if').value, 160);
      const thenText = cleanStr(document.getElementById('plan-then').value, 160);
      if (!ifText || !thenText) {
        showToast('Preencha os dois campos do plano.');
        return;
      }
      appState.plans.unshift({
        id: makeId('pln'),
        trigger: trigger,
        ifText: ifText,
        thenText: thenText,
        active: true,
        isSuggestion: false
      });
      document.getElementById('plan-if').value = '';
      document.getElementById('plan-then').value = '';
      persistState();
      renderAllViews();
      showToast('Plano adicionado.');
    });

    // Delegação global para ações em listas (planos, fricção, exclusões)
    document.addEventListener('click', (e) => {
      if (!appState) return;

      const acceptBtn = e.target.closest('[data-accept-plan-id]');
      if (acceptBtn) {
        const id = acceptBtn.dataset.acceptPlanId;
        const p = appState.plans.find((x) => x.id === id);
        if (p) {
          p.active = true;
          p.isSuggestion = false;
          persistState();
          renderAllViews();
          if (urgeFlow.active && urgeFlow.step === 3) renderUrgeStep3Plan();
          showToast('Sugestão aceita como seu plano.');
        }
        return;
      }

      const applyBtn = e.target.closest('[data-apply-plan-id]');
      if (applyBtn) {
        const id = applyBtn.dataset.applyPlanId;
        const p = appState.plans.find((x) => x.id === id);
        if (p) {
          appState.planActivations.push({
            id: makeId('act'),
            ts: Date.now(),
            date: getLocalDateKey(),
            planoId: p.id,
            planoResumo: 'Se ' + p.ifText + ', então ' + p.thenText
          });
          persistState();
          renderRegistroTab();
          showToast('Uso do plano registrado.');
        }
        return;
      }

      const delPlanBtn = e.target.closest('[data-delete-plan-id]');
      if (delPlanBtn) {
        const id = delPlanBtn.dataset.deletePlanId;
        appState.plans = appState.plans.filter((x) => x.id !== id);
        persistState();
        renderAllViews();
        showToast('Plano excluído.');
        return;
      }

      const sysBtn = e.target.closest('[data-system-action]');
      if (sysBtn) {
        DeviceBridge.openSystemScreen(sysBtn.dataset.systemAction);
        return;
      }

      const fricBtn = e.target.closest('[data-friction-id]');
      if (fricBtn) {
        const id = fricBtn.dataset.frictionId;
        const idx = appState.frictionChecked.indexOf(id);
        if (idx === -1) appState.frictionChecked.push(id);
        else appState.frictionChecked.splice(idx, 1);
        persistState();
        renderPlanoTab();
        return;
      }

      const delUrgeBtn = e.target.closest('[data-delete-urge-id]');
      if (delUrgeBtn) {
        const id = delUrgeBtn.dataset.deleteUrgeId;
        appState.urgeEvents = appState.urgeEvents.filter((x) => x.id !== id);
        persistState();
        renderAllViews();
        showToast('Travessia excluída.');
        return;
      }

      const delCheckinBtn = e.target.closest('[data-delete-checkin-id]');
      if (delCheckinBtn) {
        const id = delCheckinBtn.dataset.deleteCheckinId;
        appState.checkins = appState.checkins.filter((x) => x.id !== id);
        persistState();
        renderAllViews();
        showToast('Check-in excluído.');
        return;
      }

      const delLapseBtn = e.target.closest('[data-delete-lapse-id]');
      if (delLapseBtn) {
        const id = delLapseBtn.dataset.deleteLapseId;
        appState.lapseLogs = appState.lapseLogs.filter((x) => x.id !== id);
        persistState();
        renderAllViews();
        showToast('Revisão excluída.');
        return;
      }

      const delActBtn = e.target.closest('[data-delete-activation-id]');
      if (delActBtn) {
        const id = delActBtn.dataset.deleteActivationId;
        appState.planActivations = appState.planActivations.filter((x) => x.id !== id);
        persistState();
        renderRegistroTab();
        showToast('Registro de plano excluído.');
        return;
      }

      const delWlBtn = e.target.closest('[data-delete-wl-id]');
      if (delWlBtn) {
        const id = delWlBtn.dataset.deleteWlId;
        appState.wantLikeLogs = appState.wantLikeLogs.filter((x) => x.id !== id);
        persistState();
        renderMaisTab();
        showToast('Registro excluído.');
        return;
      }
    });

    // Janela sensível
    document.getElementById('btn-toggle-window').addEventListener('click', () => {
      if (!appState) return;
      appState.sensitiveWindow.enabled = !appState.sensitiveWindow.enabled;
      persistState();
      DeviceBridge.scheduleSensitiveNotification(appState.sensitiveWindow);
      renderPlanoTab();
      evaluateSensitiveWindow();
    });

    document.getElementById('btn-save-window').addEventListener('click', () => {
      if (!appState) return;
      const s = document.getElementById('window-start').value;
      const e = document.getElementById('window-end').value;
      if (!TIME_RE.test(s) || !TIME_RE.test(e)) {
        showToast('Informe horários válidos.');
        return;
      }
      appState.sensitiveWindow.start = s;
      appState.sensitiveWindow.end = e;
      persistState();
      DeviceBridge.scheduleSensitiveNotification(appState.sensitiveWindow);
      evaluateSensitiveWindow();
      showToast('Horário salvo.');
    });

    // Revisão de 24h
    document.getElementById('lapse-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!appState) return;
      const trigger = normalizeTrigger(document.getElementById('lapse-trigger').value);
      const barrier = cleanStr(document.getElementById('lapse-barrier').value, 160);
      const thought = cleanStr(document.getElementById('lapse-thought').value, 160);
      const adjustment = cleanStr(document.getElementById('lapse-adjustment').value, 160);
      if (!barrier && !thought && !adjustment) {
        showToast('Preencha ao menos um campo da revisão.');
        return;
      }
      appState.lapseLogs.push({
        id: makeId('lap'),
        ts: Date.now(),
        date: getLocalDateKey(),
        trigger: trigger,
        barrier: barrier,
        thought: thought,
        adjustment: adjustment
      });
      document.getElementById('lapse-barrier').value = '';
      document.getElementById('lapse-thought').value = '';
      document.getElementById('lapse-adjustment').value = '';
      persistState();
      renderAllViews();
      showToast('Revisão de 24h salva.');
    });

    // Fluxo de impulso: controles
    document.getElementById('btn-urge-close').addEventListener('click', () => finalizeUrgeFlow());
    document.getElementById('btn-urge-help').addEventListener('click', () => openDialog('urgent-help-modal', { allowEscape: true }));
    document.getElementById('btn-urgent-help-close').addEventListener('click', () => closeDialog('urgent-help-modal'));

    document.getElementById('btn-urge-to-2').addEventListener('click', () => setUrgeStep(2));
    document.getElementById('btn-urge-pause').addEventListener('click', () => toggleUrgePause());
    document.getElementById('btn-urge-sound').addEventListener('click', (e) => {
      urgeFlow.soundEnabled = !urgeFlow.soundEnabled;
      e.currentTarget.setAttribute('aria-pressed', urgeFlow.soundEnabled ? 'true' : 'false');
      e.currentTarget.textContent = urgeFlow.soundEnabled ? 'Som: ligado' : 'Som: desligado';
    });
    document.getElementById('btn-urge-to-3').addEventListener('click', () => setUrgeStep(3));

    document.getElementById('urge-trigger-group').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-urge-trigger]');
      if (!btn) return;
      handleUrgeTriggerSelection(btn.dataset.urgeTrigger);
    });
    document.getElementById('btn-urge-to-4').addEventListener('click', () => setUrgeStep(4));
    document.getElementById('btn-urge-skip-3').addEventListener('click', () => skipUrgeRegistration());

    document.getElementById('urge-outcome-group').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-urge-outcome]');
      if (!btn) return;
      urgeFlow.outcome = btn.dataset.urgeOutcome;
      document.querySelectorAll('[data-urge-outcome]').forEach((b) => {
        b.setAttribute('aria-pressed', b.dataset.urgeOutcome === urgeFlow.outcome ? 'true' : 'false');
      });
      updateUrgeSaveButton();
    });
    document.getElementById('btn-urge-save').addEventListener('click', () => saveUrgeEventRecord(false));
    document.getElementById('btn-urge-skip-4').addEventListener('click', () => skipUrgeRegistration());

    // Mais: Desfusão ACT
    const defInput = document.getElementById('defusion-input');
    const defOut = document.getElementById('defusion-output');
    const updateDefusion = () => {
      const val = cleanStr(defInput.value, 160);
      defOut.textContent = val ? 'Estou notando o pensamento de que "' + val + '".' : 'Estou notando o pensamento de que...';
    };
    defInput.addEventListener('input', updateDefusion);
    document.querySelectorAll('[data-defusion-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        defInput.value = b.dataset.defusionPreset;
        updateDefusion();
      });
    });

    // Mais: Querer vs. Gostar
    document.getElementById('want-like-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!appState || wantLikeDraft.want === null || wantLikeDraft.like === null) return;
      appState.wantLikeLogs.push({
        id: makeId('wl'),
        ts: Date.now(),
        date: getLocalDateKey(),
        want: wantLikeDraft.want,
        like: wantLikeDraft.like
      });
      wantLikeDraft = { want: null, like: null };
      document.getElementById('wl-want').value = '5';
      document.getElementById('wl-want-val').textContent = '—';
      document.getElementById('wl-like').value = '5';
      document.getElementById('wl-like-val').textContent = '—';
      document.getElementById('btn-save-wl').disabled = true;
      persistState();
      renderMaisTab();
      showToast('Comparação registrada.');
    });

    // Mais: Triagem educativa
    document.getElementById('triage-questions-container').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-triage-q]');
      if (!btn) return;
      const qid = btn.dataset.triageQ;
      const val = Number(btn.dataset.triageVal);
      triageAnswers[qid] = val;
      btn.parentElement.querySelectorAll('[data-triage-q]').forEach((b) => {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      // Esconde resultado antigo ao mudar resposta
      document.getElementById('triage-result-box').classList.add('hidden');
      const allAnswered = TRIAGE_QUESTIONS.every((q) => triageAnswers[q.id] !== undefined);
      document.getElementById('btn-eval-triage').disabled = !allAnswered;
    });
    document.getElementById('btn-eval-triage').addEventListener('click', () => evaluateTriageEducational());

    // Mais: Aparência e Objetivo
    document.querySelectorAll('[data-theme-val]').forEach((btn) => {
      btn.addEventListener('click', () => applyThemePreference(btn.dataset.themeVal));
    });
    document.querySelectorAll('[data-goal-val]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!appState) return;
        appState.goal = btn.dataset.goalVal;
        persistState();
        renderAllViews();
        showToast('Objetivo atualizado.');
      });
    });
    document.getElementById('btn-redo-onboarding').addEventListener('click', () => openOnboardingModal());

    // Mais: PIN setup e remoção
    document.getElementById('pin-setup-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!appState) return;
      const p1 = document.getElementById('pin-input-new').value;
      const p2 = document.getElementById('pin-input-confirm').value;
      const isDigits = /^\d{4,8}$/.test(p1);
      const isPhrase = p1.length >= 6;

      if (!isDigits && !isPhrase) {
        showToast('Use 4 a 8 números ou uma frase-senha com pelo menos 6 caracteres.');
        return;
      }
      if (p1 !== p2) {
        showToast('Os dois campos não conferem.');
        return;
      }

      const btn = document.getElementById('btn-save-pin');
      btn.disabled = true;
      btn.textContent = 'Cifrando...';
      try {
        const saltBytes = crypto.getRandomValues(new Uint8Array(16));
        const key = await deriveAesKey(p1, saltBytes);
        sessionCryptoKey = key;
        sessionSaltB64 = bytesToB64(saltBytes);
        isPinProtected = true;
        await persistState();
        document.getElementById('pin-input-new').value = '';
        document.getElementById('pin-input-confirm').value = '';
        renderMaisTab();
        showToast('Bloqueio local ativado.');
      } catch (_) {
        showToast('Não foi possível ativar o bloqueio neste navegador.');
      } finally {
        btn.disabled = false;
        renderMaisTab();
      }
    });

    document.getElementById('btn-remove-pin').addEventListener('click', () => {
      openConfirm({
        title: 'Remover bloqueio por PIN?',
        message: 'Seus registros voltarão a ficar em texto aberto neste navegador.',
        okLabel: 'Remover bloqueio',
        offerExport: true,
        onConfirm: async () => {
          isPinProtected = false;
          sessionCryptoKey = null;
          sessionSaltB64 = null;
          await persistState();
          renderMaisTab();
          showToast('Bloqueio removido.');
        }
      });
    });

    // Mais: Backup e Apagar tudo
    document.getElementById('btn-export-json').addEventListener('click', () => exportBackupJson());
    document.getElementById('btn-import-trigger').addEventListener('click', () => {
      document.getElementById('import-file-input').click();
    });
    document.getElementById('import-file-input').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) handleImportFile(f);
    });
    document.getElementById('btn-wipe-all').addEventListener('click', () => {
      openConfirm({
        title: 'Apagar todos os dados?',
        message: 'Todos os registros, planos e configurações deste navegador serão apagados permanentemente.',
        okLabel: 'Apagar tudo',
        offerExport: true,
        onConfirm: () => {
          wipeAllAppStorageKeys();
          isPinProtected = false;
          sessionCryptoKey = null;
          sessionSaltB64 = null;
          loadFailed = false;
          appState = getDefaultState();
          persistState();
          renderAllViews();
          showToast('Todos os dados locais foram apagados.');
        }
      });
    });

    // Modal de desbloqueio por PIN
    document.getElementById('pin-unlock-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const secret = document.getElementById('pin-unlock-input').value;
      const errEl = document.getElementById('pin-unlock-error');
      const submitBtn = document.getElementById('btn-pin-unlock-submit');
      if (!secret) return;

      errEl.classList.add('hidden');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Verificando...';

      try {
        const envStr = localStorage.getItem(ENCRYPTED_KEY);
        const { plainText, key, saltB64 } = await decryptEnvelope(envStr, secret);
        sessionCryptoKey = key;
        sessionSaltB64 = saltB64;

        let parsed;
        try {
          parsed = JSON.parse(plainText);
        } catch (_) {
          closeDialog('pin-unlock-modal');
          triggerCorruptedRecovery(plainText, true);
          return;
        }

        const res = validateAndNormalizeState(parsed, 'tolerant');
        if (!res.ok) {
          closeDialog('pin-unlock-modal');
          triggerCorruptedRecovery(plainText, true);
          return;
        }

        appState = res.state;
        if (res.discardedCount > 0) {
          showDiscardedNotice(plainText, res.discardedCount, true);
        }
        document.getElementById('pin-unlock-input').value = '';
        closeDialog('pin-unlock-modal');
        startAppAfterUnlock();
      } catch (_) {
        errEl.textContent = 'PIN ou frase-senha incorreto.';
        errEl.classList.remove('hidden');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Desbloquear';
      }
    });

    document.getElementById('btn-pin-urge-bypass').addEventListener('click', () => {
      openUrgeFlow({ withoutUnlock: true });
    });

    document.getElementById('btn-pin-wipe').addEventListener('click', () => {
      openConfirm({
        title: 'Apagar dados cifrados?',
        message: 'Se você esqueceu o PIN, não é possível recuperar os registros. Apagar tudo permite recomeçar do zero.',
        okLabel: 'Apagar tudo',
        offerExport: false,
        onConfirm: () => {
          wipeAllAppStorageKeys();
          isPinProtected = false;
          sessionCryptoKey = null;
          sessionSaltB64 = null;
          loadFailed = false;
          appState = getDefaultState();
          persistState();
          closeDialog('pin-unlock-modal');
          startAppAfterUnlock();
          showToast('Dados cifrados apagados.');
        }
      });
    });

    // Modal de Onboarding
    document.getElementById('onboarding-goal-group').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ob-goal]');
      if (!btn) return;
      onboardingDraft.goal = btn.dataset.obGoal;
      document.querySelectorAll('[data-ob-goal]').forEach((b) => {
        b.setAttribute('aria-pressed', b.dataset.obGoal === onboardingDraft.goal ? 'true' : 'false');
      });
      document.getElementById('btn-ob-next-1').disabled = false;
    });

    document.getElementById('btn-ob-next-1').addEventListener('click', () => {
      document.getElementById('onboarding-step-label').textContent = 'Passo 2 de 3';
      document.getElementById('onboarding-step-1').classList.add('hidden');
      document.getElementById('onboarding-step-2').classList.remove('hidden');
    });

    document.getElementById('btn-ob-window-toggle').addEventListener('click', (e) => {
      onboardingDraft.windowEnabled = !onboardingDraft.windowEnabled;
      e.currentTarget.setAttribute('aria-pressed', onboardingDraft.windowEnabled ? 'true' : 'false');
      e.currentTarget.textContent = onboardingDraft.windowEnabled ? 'Lembrete ativado' : 'Deixar desligado por enquanto';
      document.getElementById('ob-window-times').classList.toggle('hidden', !onboardingDraft.windowEnabled);
    });

    document.getElementById('btn-ob-next-2').addEventListener('click', () => {
      document.getElementById('onboarding-step-label').textContent = 'Passo 3 de 3';
      document.getElementById('onboarding-step-2').classList.add('hidden');
      document.getElementById('onboarding-step-3').classList.remove('hidden');
    });

    document.getElementById('btn-ob-finish').addEventListener('click', () => {
      if (!appState) return;
      if (onboardingDraft.goal) appState.goal = onboardingDraft.goal;
      appState.sensitiveWindow.enabled = onboardingDraft.windowEnabled;
      if (onboardingDraft.windowEnabled) {
        const s = document.getElementById('ob-window-start').value;
        const e = document.getElementById('ob-window-end').value;
        if (TIME_RE.test(s)) appState.sensitiveWindow.start = s;
        if (TIME_RE.test(e)) appState.sensitiveWindow.end = e;
      }
      appState.onboardingDone = true;
      persistState();
      closeDialog('onboarding-modal');
      renderAllViews();
    });

    // Modal de confirmação
    document.getElementById('btn-confirm-export-first').addEventListener('click', () => exportBackupJson());
    document.getElementById('btn-confirm-cancel').addEventListener('click', () => {
      confirmCallback = null;
      closeDialog('confirm-modal');
    });
    document.getElementById('btn-confirm-ok').addEventListener('click', () => {
      const cb = confirmCallback;
      confirmCallback = null;
      closeDialog('confirm-modal');
      if (cb) cb();
    });
  }

  function boot() {
    applyThemePreference(getStoredTheme());

    if (window.location.protocol === 'file:') {
      document.getElementById('file-protocol-notice').classList.remove('hidden');
    }

    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }

    bindEvents();

    const encrypted = localStorage.getItem(ENCRYPTED_KEY);
    if (encrypted) {
      isPinProtected = true;
      isUnlocked = false;
      openDialog('pin-unlock-modal', { allowEscape: false });
      return;
    }

    const legacyMig = migrateLegacyV1IfPresent();
    if (legacyMig) {
      appState = legacyMig.state;
      persistState();
      startAppAfterUnlock();
      return;
    }

    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      appState = getDefaultState();
      persistState();
      startAppAfterUnlock();
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      const res = validateAndNormalizeState(parsed, 'tolerant');
      if (!res.ok) {
        triggerCorruptedRecovery(raw, false);
        return;
      }
      appState = res.state;
      if (res.discardedCount > 0) {
        showDiscardedNotice(raw, res.discardedCount, false);
      }
      startAppAfterUnlock();
    } catch (_) {
      triggerCorruptedRecovery(raw, false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  // Registro silencioso do Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
