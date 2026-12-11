(function () {
  'use strict';

  /* ================= CONSTANTES E CHAVES ================= */
  const STORAGE_KEY = 'retomando_controle_state_v2';
  const ENCRYPTED_KEY = 'retomando_controle_enc_v2';
  const LEGACY_KEY = 'retomando_o_controle_v1';
  const THEME_KEY = 'retomando_controle_theme';
  const STORAGE_PREFIX = 'retomando_controle_';
  const SCHEMA_VERSION = 4;

  const GUIDED_TRACK_DAYS = [
    {
      day: 1,
      title: 'Dia 1: Vontade não é ordem',
      concept: 'Sentir impulso não obriga a agir. Observar a sensação por alguns minutos cria espaço para escolha.',
      action: 'Ação (1 min): abra a travessia quando notar vontade ou faça 3 expirações longas agora.'
    },
    {
      day: 2,
      title: 'Dia 2: Nomear o gatilho',
      concept: 'Muitos episódios começam com cansaço, estresse, tédio ou solidão, antes mesmo de pensar em tela.',
      action: 'Ação (1 min): faça o check-in hoje à noite marcando o estado predominante.'
    },
    {
      day: 3,
      title: 'Dia 3: Mudar de ambiente',
      concept: 'Alterar o cômodo ou a posição física interrompe o piloto automático mais rápido do que tentar debater com o pensamento.',
      action: 'Ação (1 min): cadastre 3 atividades offline rápidas na sua lista "O que fazer agora".'
    },
    {
      day: 4,
      title: 'Dia 4: Atrasar a decisão',
      concept: 'Você não precisa decidir para sempre, apenas adiar a ação imediata por alguns minutos.',
      action: 'Ação (1 min): aceite ou crie um plano Se-Então na aba Plano.'
    },
    {
      day: 5,
      title: 'Dia 5: Afastar o celular',
      concept: 'Deixar o aparelho fora do alcance da cama reduz o uso impulsivo à noite sem depender de força de vontade.',
      action: 'Ação (1 min): defina onde o celular vai ficar hoje antes de deitar e ative a proteção de bateria.'
    },
    {
      day: 6,
      title: 'Dia 6: Observar o que mudou',
      concept: 'Comparar a intensidade antes e depois ajuda a perceber padrões reais em vez de suposições.',
      action: 'Ação (1 min): revise a grade de 30 dias e os padrões observados na aba Registro.'
    },
    {
      day: 7,
      title: 'Dia 7: Revisar sem culpa',
      concept: 'Autocrítica excessiva aumenta o estresse e favorece novas recaídas. Revisar o contexto gera ajustes práticos.',
      action: 'Ação (1 min): escreva ou revise seu lembrete do eu lúcido na aba Plano.'
    }
  ];

  const SOCIAL_PLAN_TEMPLATES = [
    {
      id: 'soc_1',
      trigger: 'Solidão ou tédio',
      ifText: 'eu abrir Instagram, TikTok ou YouTube Shorts por tédio',
      thenText: 'fechar o aplicativo em 10 segundos e escolher uma atividade da minha lista offline'
    },
    {
      id: 'soc_2',
      trigger: 'Cansaço',
      ifText: 'eu começar a rolar vídeos curtos na cama à noite',
      thenText: 'bloquear a tela, colocar o aparelho longe da cama e beber um copo de água'
    },
    {
      id: 'soc_3',
      trigger: 'Estresse',
      ifText: 'eu ficar sozinho no X ou redes sociais logo após o trabalho',
      thenText: 'sair do cômodo por 3 minutos e fazer uma pausa sem tela'
    }
  ];
  const PBKDF2_ITERATIONS = 600000;
  const AUTO_LOCK_MS = 3 * 60 * 1000;
  const URGE_DURATION_SEC = 180;
  const VALID_URGE_DURATIONS = [60, 180, 300];
  const QUICK_MICRO_ACTIONS = [
    'Coloque o celular fora do alcance das mãos por alguns minutos.',
    'Vá até a cozinha e beba um copo de água devagar.',
    'Lave o rosto e as mãos com água fria.',
    'Mude de cômodo agora e deixe a porta aberta.',
    'Faça cinco expirações lentas com os pés apoiados no chão.',
    'Envie uma mensagem breve para alguém de confiança.',
    'Faça uma tarefa manual curta por 2 minutos (arrumar a mesa ou lavar um copo).'
  ];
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
        apps: 'application',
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
        if (typeof localNotif.createChannel === 'function') {
          await localNotif.createChannel({
            id: 'retomando_silencioso',
            name: 'Lembrete discreto',
            description: 'Aviso discreto de horário sensível sem som nem vibração padrão',
            importance: 2,
            sound: null,
            vibration: false,
            visibility: 0
          }).catch(() => {});
        }
        if (typeof localNotif.registerActionTypes === 'function') {
          await localNotif.registerActionTypes({
            types: [
              {
                id: 'SENSITIVE_WINDOW_ACTIONS',
                actions: [
                  { id: 'im_ok', title: 'Estou bem', destructive: false, foreground: false },
                  { id: 'open_urge', title: 'Abrir travessia', destructive: false, foreground: true }
                ]
              }
            ]
          }).catch(() => {});
        }
        await localNotif.schedule({
          notifications: [
            {
              id: 1001,
              title: 'Lembrete de rotina',
              body: 'Toque para revisar seu plano.',
              channelId: 'retomando_silencioso',
              actionTypeId: 'SENSITIVE_WINDOW_ACTIONS',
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
    },
    triggerHapticTransition: function () {
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return;
      const plugins = (window.Capacitor && window.Capacitor.Plugins) ? window.Capacitor.Plugins : {};
      if (this.isNative() && plugins.Haptics && typeof plugins.Haptics.impact === 'function') {
        plugins.Haptics.impact({ style: 'LIGHT' }).catch(() => {});
        return;
      }
      if (navigator && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(25); } catch (_) {}
      }
    },
    initNativeListeners: function () {
      const plugins = (window.Capacitor && window.Capacitor.Plugins) ? window.Capacitor.Plugins : {};
      const localNotif = plugins.LocalNotifications;
      if (this.isNative() && localNotif && typeof localNotif.addListener === 'function') {
        localNotif.addListener('localNotificationActionPerformed', (ev) => {
          const actionId = ev && ev.actionId ? ev.actionId : '';
          if (actionId === 'open_urge') {
            openUrgeFlow({ withoutUnlock: !isUnlocked });
          }
          // 'im_ok' apenas dispensa sem criar registro automático
        }).catch(() => {});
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
  let confirmRequirePin = false;
  let confirmDelayTimerId = null;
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
    audioMode: 'off',
    hapticsActive: false,
    ambientSource: null,
    ambientGain: null,
    durationSec: URGE_DURATION_SEC,
    quickActionIdx: -1,
    chosenAction: null,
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

  let pactDraftAction = null;
  let editingActivityId = null;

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
      wantLikeLogs: [],
      showEpisodeClock: false,
      dailyPact: null,
      personalActivities: [],
      preTriggers: [],
      guidedTrack: {
        currentDay: 1,
        completedDays: [],
        skippedDays: [],
        collapsed: false
      },
      lucidNote: {
        text: '',
        showInUrge: true
      },
      hapticsEnabled: false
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

    if (strict && rawObj.schemaVersion !== undefined && rawObj.schemaVersion !== 1 && rawObj.schemaVersion !== 2 && rawObj.schemaVersion !== 3 && rawObj.schemaVersion !== 4) {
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
            duracaoEscolhidaSeg: VALID_URGE_DURATIONS.includes(Number(u.duracaoEscolhidaSeg)) ? Number(u.duracaoEscolhidaSeg) : URGE_DURATION_SEC,
            acaoEscolhida: u.acaoEscolhida ? cleanStr(u.acaoEscolhida, 160) : null,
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

    base.showEpisodeClock = Boolean(rawObj.showEpisodeClock);

    if (rawObj.dailyPact && typeof rawObj.dailyPact === 'object' && !Array.isArray(rawObj.dailyPact)) {
      const dp = rawObj.dailyPact;
      const exp = Number(dp.expiresAt);
      const tsP = Number(dp.ts);
      const actText = cleanStr(dp.action || '', 120);
      if (Number.isFinite(exp) && Number.isFinite(tsP) && actText) {
        base.dailyPact = { active: Boolean(dp.active), ts: tsP, expiresAt: exp, action: actText };
      } else if (strict) {
        return { ok: false, error: 'Pacto de 24h inválido no backup.' };
      } else {
        discardedCount++;
      }
    }

    if (rawObj.personalActivities !== undefined) {
      if (!Array.isArray(rawObj.personalActivities)) {
        if (strict) return { ok: false, error: 'Lista pessoal de atividades inválida.' };
        discardedCount++;
      } else {
        const outAct = [];
        for (let i = 0; i < rawObj.personalActivities.length && outAct.length < 5; i++) {
          const item = rawObj.personalActivities[i];
          const txt = item && typeof item.text === 'string' ? cleanStr(item.text, 100) : '';
          if (!item || typeof item !== 'object' || !isValidId(item.id) || !txt) {
            if (strict) return { ok: false, error: 'Atividade pessoal inválida no backup.' };
            discardedCount++;
            continue;
          }
          outAct.push({ id: item.id, text: txt });
        }
        base.personalActivities = outAct;
      }
    }

    if (rawObj.preTriggers !== undefined) {
      if (!Array.isArray(rawObj.preTriggers)) {
        if (strict) return { ok: false, error: 'Lista de pré-gatilhos inválida.' };
        discardedCount++;
      } else {
        const outPre = [];
        for (let i = 0; i < rawObj.preTriggers.length; i++) {
          const item = rawObj.preTriggers[i];
          const beh = item && typeof item.behavior === 'string' ? cleanStr(item.behavior, 120) : '';
          const act = item && typeof item.action === 'string' ? cleanStr(item.action, 160) : '';
          if (!item || typeof item !== 'object' || !isValidId(item.id) || !beh || !act) {
            if (strict) return { ok: false, error: 'Pré-gatilho inválido no backup.' };
            discardedCount++;
            continue;
          }
          outPre.push({ id: item.id, behavior: beh, action: act });
        }
        base.preTriggers = outPre;
      }
    }

    if (rawObj.guidedTrack && typeof rawObj.guidedTrack === 'object' && !Array.isArray(rawObj.guidedTrack)) {
      const gt = rawObj.guidedTrack;
      const curD = clampInt(gt.currentDay, 1, 7);
      const comp = Array.isArray(gt.completedDays) ? gt.completedDays.map((n) => clampInt(n, 1, 7)).filter((n) => n !== null) : [];
      const skip = Array.isArray(gt.skippedDays) ? gt.skippedDays.map((n) => clampInt(n, 1, 7)).filter((n) => n !== null) : [];
      base.guidedTrack = {
        currentDay: curD !== null ? curD : 1,
        completedDays: Array.from(new Set(comp)),
        skippedDays: Array.from(new Set(skip)),
        collapsed: Boolean(gt.collapsed)
      };
    }

    if (rawObj.lucidNote && typeof rawObj.lucidNote === 'object' && !Array.isArray(rawObj.lucidNote)) {
      base.lucidNote = {
        text: cleanStr(rawObj.lucidNote.text || '', 280),
        showInUrge: rawObj.lucidNote.showInUrge !== false
      };
    }

    base.hapticsEnabled = Boolean(rawObj.hapticsEnabled);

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
    stopAmbientAudio();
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

  function clearConfirmDelay() {
    if (confirmDelayTimerId) {
      clearInterval(confirmDelayTimerId);
      confirmDelayTimerId = null;
    }
  }

  function openConfirm(config) {
    clearConfirmDelay();
    document.getElementById('confirm-title').textContent = config.title || 'Confirmar ação';
    document.getElementById('confirm-message').textContent = config.message || '';
    const okBtn = document.getElementById('btn-confirm-ok');
    const baseOkLabel = config.okLabel || 'Confirmar';
    okBtn.textContent = baseOkLabel;
    okBtn.disabled = false;

    const exportBtn = document.getElementById('btn-confirm-export-first');
    if (config.offerExport && appState && isUnlocked) {
      exportBtn.classList.remove('hidden');
    } else {
      exportBtn.classList.add('hidden');
    }

    const planRem = document.getElementById('confirm-plan-reminder');
    if (config.showPlanReminder && appState && isUnlocked) {
      const activePlan = appState.plans.find((p) => p.active);
      if (activePlan) {
        planRem.textContent = 'Lembrete do seu plano: Se ' + activePlan.ifText + ', então ' + activePlan.thenText + '.';
        planRem.classList.remove('hidden');
      } else {
        planRem.classList.add('hidden');
      }
    } else {
      planRem.classList.add('hidden');
    }

    const pinWrap = document.getElementById('confirm-pin-wrap');
    const pinInput = document.getElementById('confirm-pin-input');
    const pinErr = document.getElementById('confirm-pin-error');
    pinInput.value = '';
    pinErr.classList.add('hidden');
    confirmRequirePin = Boolean(config.requirePin && isPinProtected);
    if (confirmRequirePin) {
      pinWrap.classList.remove('hidden');
    } else {
      pinWrap.classList.add('hidden');
    }

    if (config.delaySec && config.delaySec > 0) {
      let left = config.delaySec;
      okBtn.disabled = true;
      okBtn.textContent = baseOkLabel + ' (' + left + 's)';
      confirmDelayTimerId = setInterval(() => {
        left--;
        if (left <= 0) {
          clearConfirmDelay();
          okBtn.disabled = false;
          okBtn.textContent = baseOkLabel;
        } else {
          okBtn.textContent = baseOkLabel + ' (' + left + 's)';
        }
      }, 1000);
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

  function renderGuidedTrack() {
    if (!appState) return;
    const card = document.getElementById('guided-track-card');
    const collapsedBox = document.getElementById('guided-track-collapsed');
    const gt = appState.guidedTrack || { currentDay: 1, completedDays: [], skippedDays: [], collapsed: false };

    const doneCount = gt.completedDays.length;
    if (gt.collapsed || doneCount >= 7) {
      card.classList.add('hidden');
      collapsedBox.classList.remove('hidden');
      document.getElementById('btn-track-reopen').textContent = doneCount >= 7
        ? 'Trilha de 7 dias concluída (rever)'
        : 'Reabrir trilha de 7 dias (' + doneCount + ' de 7)';
      return;
    }

    card.classList.remove('hidden');
    collapsedBox.classList.add('hidden');

    const dayInfo = GUIDED_TRACK_DAYS.find((d) => d.day === gt.currentDay) || GUIDED_TRACK_DAYS[0];
    document.getElementById('track-day-title').textContent = dayInfo.title;
    document.getElementById('track-progress-label').textContent = 'Dia ' + dayInfo.day + ' de 7';
    document.getElementById('track-concept-text').textContent = dayInfo.concept;
    document.getElementById('track-action-text').textContent = dayInfo.action;
  }

  function renderDailyPact() {
    if (!appState) return;
    const activeBox = document.getElementById('daily-pact-active');
    const setupBox = document.getElementById('daily-pact-setup');
    const timerEl = document.getElementById('daily-pact-timer');
    const actionDisplay = document.getElementById('daily-pact-action-display');

    const now = Date.now();
    if (appState.dailyPact && appState.dailyPact.active && appState.dailyPact.expiresAt > now) {
      const remMs = appState.dailyPact.expiresAt - now;
      const hrs = Math.floor(remMs / 3600000);
      const mins = Math.floor((remMs % 3600000) / 60000);
      timerEl.textContent = 'Expira em ' + hrs + 'h ' + String(mins).padStart(2, '0') + 'm';
      actionDisplay.textContent = 'Ação escolhida: ' + appState.dailyPact.action + '.';
      activeBox.classList.remove('hidden');
      setupBox.classList.add('hidden');
    } else {
      if (appState.dailyPact && appState.dailyPact.active && appState.dailyPact.expiresAt <= now) {
        appState.dailyPact = null;
        persistState();
      }
      timerEl.textContent = '';
      activeBox.classList.add('hidden');
      setupBox.classList.remove('hidden');
      document.getElementById('btn-activate-pact').disabled = false;
    }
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

    renderGuidedTrack();
    renderDailyPact();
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
    document.getElementById('btn-save-checkin').disabled = false;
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
  function renderSocialPlanTemplates() {
    if (!appState) return;
    const list = document.getElementById('social-plan-templates');
    list.textContent = '';
    SOCIAL_PLAN_TEMPLATES.forEach((tpl) => {
      const alreadyAdded = appState.plans.some((p) => p.ifText === tpl.ifText && p.thenText === tpl.thenText);
      const li = document.createElement('li');
      li.className = 'plain-list-item';

      const p = document.createElement('p');
      p.style.marginBottom = '0';
      const b1 = document.createElement('strong');
      b1.textContent = 'Se ';
      const b2 = document.createElement('strong');
      b2.textContent = ' Então ';
      p.appendChild(b1);
      p.appendChild(document.createTextNode(tpl.ifText + '.'));
      p.appendChild(b2);
      p.appendChild(document.createTextNode(tpl.thenText + '.'));
      li.appendChild(p);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = alreadyAdded ? 'btn-ghost btn-compact' : 'btn-outline btn-compact';
      btn.textContent = alreadyAdded ? 'Já está nos seus planos' : 'Adicionar aos meus planos';
      btn.disabled = alreadyAdded;
      btn.dataset.addSocialPlan = tpl.id;
      li.appendChild(btn);

      list.appendChild(li);
    });
  }

  function renderLucidNote() {
    if (!appState) return;
    const note = appState.lucidNote || { text: '', showInUrge: true };
    const input = document.getElementById('lucid-note-input');
    const statusEl = document.getElementById('lucid-note-status');
    const toggleBtn = document.getElementById('btn-lucid-toggle-vis');
    const delBtn = document.getElementById('btn-lucid-delete');

    if (document.activeElement !== input) {
      input.value = note.text || '';
    }

    if (note.text) {
      statusEl.textContent = note.showInUrge ? 'Visível na travessia' : 'Oculto na travessia';
      toggleBtn.classList.remove('hidden');
      toggleBtn.textContent = note.showInUrge ? 'Ocultar na travessia' : 'Mostrar na travessia';
      delBtn.classList.remove('hidden');
    } else {
      statusEl.textContent = 'Não definido';
      toggleBtn.classList.add('hidden');
      delBtn.classList.add('hidden');
    }
  }

  function renderPersonalActivities() {
    if (!appState) return;
    const list = document.getElementById('personal-activities-list');
    const countEl = document.getElementById('personal-activities-count');
    const drawBtn = document.getElementById('btn-draw-activity');
    const addBtn = document.getElementById('btn-add-activity');
    list.textContent = '';

    const items = appState.personalActivities || [];
    countEl.textContent = items.length + ' de 5';
    drawBtn.disabled = items.length === 0;
    addBtn.textContent = editingActivityId ? 'Salvar edição' : 'Adicionar atividade';

    if (items.length === 0) {
      const li = document.createElement('li');
      li.className = 'plain-list-item text-muted';
      li.textContent = 'Nenhuma atividade cadastrada ainda. Use as sugestões abaixo ou escreva a sua.';
      list.appendChild(li);
      return;
    }

    items.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'plain-list-item';
      const row = document.createElement('div');
      row.className = 'plain-list-row';

      const txt = document.createElement('div');
      txt.className = 'plain-list-content';
      txt.textContent = item.text;
      row.appendChild(txt);

      const actions = document.createElement('div');
      actions.className = 'btn-group';
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-ghost btn-compact';
      editBtn.textContent = 'Editar';
      editBtn.dataset.editActivityId = item.id;
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-ghost btn-compact';
      delBtn.textContent = 'Excluir';
      delBtn.dataset.deleteActivityId = item.id;
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      row.appendChild(actions);

      li.appendChild(row);
      list.appendChild(li);
    });
  }

  function renderPreTriggers() {
    if (!appState) return;
    const list = document.getElementById('pre-triggers-list');
    list.textContent = '';
    const items = appState.preTriggers || [];

    if (items.length === 0) {
      const li = document.createElement('li');
      li.className = 'plain-list-item text-muted';
      li.textContent = 'Nenhum pré-gatilho registrado ainda.';
      list.appendChild(li);
      return;
    }

    items.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'plain-list-item';
      const row = document.createElement('div');
      row.className = 'plain-list-row';

      const info = document.createElement('div');
      info.className = 'plain-list-content';
      info.textContent = 'Quando eu começar a "' + item.behavior.toLowerCase() + '", vou ' + item.action + '.';
      row.appendChild(info);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-ghost btn-compact';
      delBtn.textContent = 'Excluir';
      delBtn.dataset.deletePretriggerId = item.id;
      row.appendChild(delBtn);

      li.appendChild(row);
      list.appendChild(li);
    });
  }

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
    renderSocialPlanTemplates();
    renderLucidNote();
    renderPersonalActivities();
    renderPreTriggers();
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

  function render30DayGridAndClock() {
    if (!appState) return;
    const container = document.getElementById('grid-30d-container');
    const summaryEl = document.getElementById('grid-30d-summary');
    container.textContent = '';

    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const days = [];
    for (let i = 29; i >= 0; i--) {
      days.push(getLocalDateKey(new Date(today.getTime() - i * 86400000)));
    }
    const daySet = new Set(days);

    const checkinDays = new Set();
    const urgeDays = new Set();
    const lapseDays = new Set();
    let urgeCount30 = 0;

    appState.checkins.forEach((c) => {
      if (daySet.has(c.date)) checkinDays.add(c.date);
    });
    appState.urgeEvents.forEach((u) => {
      if (daySet.has(u.date)) {
        urgeDays.add(u.date);
        urgeCount30++;
      }
    });
    appState.lapseLogs.forEach((l) => {
      if (daySet.has(l.date)) lapseDays.add(l.date);
    });

    let activeDaysCount = 0;

    days.forEach((dk) => {
      const hasC = checkinDays.has(dk);
      const hasU = urgeDays.has(dk);
      const hasL = lapseDays.has(dk);
      const typesCount = (hasC ? 1 : 0) + (hasU ? 1 : 0) + (hasL ? 1 : 0);

      let cls = 'day-cell day-empty';
      let statusDesc = 'sem registro';
      if (typesCount > 1) {
        cls = 'day-cell day-multi';
        statusDesc = 'mais de uma atividade registrada';
        activeDaysCount++;
      } else if (hasL) {
        cls = 'day-cell day-lapse';
        statusDesc = 'lapso revisado';
        activeDaysCount++;
      } else if (hasU) {
        cls = 'day-cell day-urge';
        statusDesc = 'travessia registrada';
        activeDaysCount++;
      } else if (hasC) {
        cls = 'day-cell day-checkin';
        statusDesc = 'check-in realizado';
        activeDaysCount++;
      }

      const cell = document.createElement('div');
      cell.className = cls;
      cell.setAttribute('role', 'listitem');
      cell.setAttribute('aria-label', formatDateBr(dk) + ': ' + statusDesc);
      cell.textContent = dk.slice(8, 10);
      container.appendChild(cell);
    });

    summaryEl.textContent = 'Nos últimos 30 dias, você registrou observações em ' + activeDaysCount + (activeDaysCount === 1 ? ' dia' : ' dias') + ' e atravessou ' + urgeCount30 + (urgeCount30 === 1 ? ' momento de vontade.' : ' momentos de vontade.');

    // Relógio opcional desde o último episódio
    const toggleBtn = document.getElementById('btn-toggle-clock');
    const clockBox = document.getElementById('episode-clock-box');
    const showClock = Boolean(appState.showEpisodeClock);
    toggleBtn.setAttribute('aria-pressed', showClock ? 'true' : 'false');
    toggleBtn.textContent = showClock ? 'Ocultar tempo desde o último episódio' : 'Mostrar tempo desde o último episódio';

    if (!showClock) {
      clockBox.classList.add('hidden');
      return;
    }

    clockBox.classList.remove('hidden');
    let lastEpisodeTs = null;
    appState.urgeEvents.forEach((u) => {
      if (u.desfecho === 'usei' && (!lastEpisodeTs || u.ts > lastEpisodeTs)) {
        lastEpisodeTs = u.ts;
      }
    });
    appState.lapseLogs.forEach((l) => {
      if (!lastEpisodeTs || l.ts > lastEpisodeTs) {
        lastEpisodeTs = l.ts;
      }
    });
    appState.checkins.forEach((c) => {
      const low = (c.outcome || '').toLowerCase();
      if (low.includes('houve') || low.includes('acima') || low.includes('fora do que')) {
        if (!lastEpisodeTs || c.ts > lastEpisodeTs) lastEpisodeTs = c.ts;
      }
    });

    const mainClockEl = document.getElementById('episode-clock-main');
    const ctxClockEl = document.getElementById('episode-clock-context');

    if (!lastEpisodeTs) {
      mainClockEl.textContent = 'Nenhum episódio registrado nos seus dados.';
    } else {
      const diffMs = Math.max(0, Date.now() - lastEpisodeTs);
      const totalHours = Math.floor(diffMs / 3600000);
      const dCount = Math.floor(totalHours / 24);
      const hCount = totalHours % 24;
      mainClockEl.textContent = dCount + (dCount === 1 ? ' dia e ' : ' dias e ') + hCount + (hCount === 1 ? ' hora desde o último episódio.' : ' horas desde o último episódio.');
    }
    ctxClockEl.textContent = activeDaysCount + ' de 30 dias com observação ou travessia.';
  }

  function renderSkillMilestones() {
    if (!appState) return;
    const list = document.getElementById('milestones-list');
    list.textContent = '';

    const urges = appState.urgeEvents || [];
    const checkins = appState.checkins || [];
    const lapses = appState.lapseLogs || [];
    const acts = appState.planActivations || [];
    const hasBarrier = (appState.frictionChecked || []).length > 0;

    const dropsCount = urges.filter((u) => typeof u.intensidadeDepois === 'number' && u.intensidadeDepois < u.intensidadeAntes).length;
    const delayedCount = urges.filter((u) => u.desfecho === 'adiei').length;
    const leftScreenCount = urges.filter((u) => u.desfecho === 'sai_da_tela').length;
    const barrierNights = hasBarrier ? new Set(checkins.map((c) => c.date)).size : 0;

    const milestones = [
      {
        title: 'Você praticou uma resposta diferente em 5 momentos',
        current: urges.length,
        target: 5
      },
      {
        title: '5 travessias com queda de intensidade',
        current: dropsCount,
        target: 5
      },
      {
        title: '7 check-ins diários registrados',
        current: checkins.length,
        target: 7
      },
      {
        title: '3 revisões pós-lapso feitas sem autocrítica punitiva',
        current: lapses.length,
        target: 3
      },
      {
        title: '3 ativações de plano Se-Então',
        current: acts.length,
        target: 3
      },
      {
        title: '3 noites com pelo menos uma barreira física ativa',
        current: barrierNights,
        target: 3
      },
      {
        title: 'Primeira vez que adiou um impulso',
        current: delayedCount,
        target: 1
      },
      {
        title: 'Primeira vez que saiu da tela durante a vontade',
        current: leftScreenCount,
        target: 1
      }
    ];

    milestones.forEach((m) => {
      const done = m.current >= m.target;
      const li = document.createElement('li');
      li.className = 'plain-list-item';
      const row = document.createElement('div');
      row.className = 'plain-list-row';

      const info = document.createElement('div');
      info.className = 'plain-list-content';
      info.textContent = m.title;

      const tag = document.createElement('span');
      tag.className = 'status-tag tabular';
      tag.textContent = done ? 'Praticado' : Math.min(m.current, m.target) + ' de ' + m.target;
      if (done) {
        tag.style.borderColor = 'var(--acao)';
        tag.style.color = 'var(--acao)';
      }

      row.appendChild(info);
      row.appendChild(tag);
      li.appendChild(row);
      list.appendChild(li);
    });
  }

  function computeLocalInsightsData(daysLimit) {
    const now = Date.now();
    const cutoff = daysLimit ? now - daysLimit * 86400000 : 0;
    const urges = (appState.urgeEvents || []).filter((u) => u.ts >= cutoff);
    const checkins = (appState.checkins || []).filter((c) => c.ts >= cutoff);
    const lapses = (appState.lapseLogs || []).filter((l) => l.ts >= cutoff);

    const timeSlots = [
      { key: 'madrugada', label: '00h às 06h', count: 0 },
      { key: 'manha', label: '06h às 12h', count: 0 },
      { key: 'tarde', label: '12h às 18h', count: 0 },
      { key: 'noite', label: '18h às 22h', count: 0 },
      { key: 'tarde_noite', label: '22h às 00h', count: 0 }
    ];
    const weekdays = [
      { idx: 1, label: 'Seg', full: 'segundas', count: 0 },
      { idx: 2, label: 'Ter', full: 'terças', count: 0 },
      { idx: 3, label: 'Qua', full: 'quartas', count: 0 },
      { idx: 4, label: 'Qui', full: 'quintas', count: 0 },
      { idx: 5, label: 'Sex', full: 'sextas', count: 0 },
      { idx: 6, label: 'Sáb', full: 'sábados', count: 0 },
      { idx: 0, label: 'Dom', full: 'domingos', count: 0 }
    ];

    const timeEvents = urges.concat(lapses);
    timeEvents.forEach((ev) => {
      const d = new Date(ev.ts);
      const h = d.getHours();
      if (h < 6) timeSlots[0].count++;
      else if (h < 12) timeSlots[1].count++;
      else if (h < 18) timeSlots[2].count++;
      else if (h < 22) timeSlots[3].count++;
      else timeSlots[4].count++;

      const wd = d.getDay();
      const wdObj = weekdays.find((w) => w.idx === wd);
      if (wdObj) wdObj.count++;
    });

    // Relações sono, estresse e emoção (check-ins)
    const sleepGroups = { Ruim: [], Regular: [], Bom: [] };
    const stressHigh = [];
    const stressLow = [];
    const emotionGroups = {};

    checkins.forEach((c) => {
      if (sleepGroups[c.sleep]) sleepGroups[c.sleep].push(c.urge);
      if (c.stress >= 6) stressHigh.push(c.urge);
      else if (c.stress <= 4) stressLow.push(c.urge);
      if (c.emotion) {
        if (!emotionGroups[c.emotion]) emotionGroups[c.emotion] = [];
        emotionGroups[c.emotion].push(c.urge);
      }
    });

    // Ranking de ações / planos que reduziram intensidade
    const actionStats = {};
    urges.forEach((u) => {
      if (typeof u.intensidadeDepois !== 'number') return;
      const drop = u.intensidadeAntes - u.intensidadeDepois;
      let label = u.acaoEscolhida;
      if (!label && u.planoId) {
        const p = (appState.plans || []).find((x) => x.id === u.planoId);
        if (p) label = 'Plano: ' + p.thenText;
      }
      if (!label) return;
      if (!actionStats[label]) actionStats[label] = { label: label, drops: [] };
      actionStats[label].drops.push(drop);
    });

    const rankedActions = Object.values(actionStats)
      .map((st) => ({
        label: st.label,
        n: st.drops.length,
        avgDrop: st.drops.reduce((a, b) => a + b, 0) / st.drops.length
      }))
      .sort((a, b) => b.avgDrop - a.avgDrop);

    return {
      urges: urges,
      checkins: checkins,
      lapses: lapses,
      timeEventsCount: timeEvents.length,
      timeSlots: timeSlots,
      weekdays: weekdays,
      sleepGroups: sleepGroups,
      stressHigh: stressHigh,
      stressLow: stressLow,
      emotionGroups: emotionGroups,
      rankedActions: rankedActions
    };
  }

  function avgArr(arr) {
    if (!arr || arr.length === 0) return null;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  }

  function fmtPtNum(num) {
    return (Math.round(num * 10) / 10).toFixed(1).replace('.', ',');
  }

  function renderHeatBars(container, items, emptyText) {
    container.textContent = '';
    const maxVal = items.reduce((m, it) => Math.max(m, it.count), 0);
    if (maxVal === 0) {
      const p = document.createElement('p');
      p.className = 'text-muted';
      p.textContent = emptyText;
      container.appendChild(p);
      return;
    }

    items.forEach((it) => {
      const row = document.createElement('div');
      row.className = 'heat-row';

      const lbl = document.createElement('span');
      lbl.textContent = it.label;

      const track = document.createElement('div');
      track.className = 'heat-bar-track';
      track.setAttribute('aria-hidden', 'true');

      const fill = document.createElement('div');
      const pct = Math.round((it.count / maxVal) * 100);
      fill.className = it.count === maxVal && maxVal >= 2 ? 'heat-bar-fill heat-peak' : 'heat-bar-fill';
      fill.style.width = pct + '%';
      track.appendChild(fill);

      const cnt = document.createElement('span');
      cnt.className = 'tabular text-support';
      cnt.style.textAlign = 'right';
      cnt.textContent = String(it.count);

      row.appendChild(lbl);
      row.appendChild(track);
      row.appendChild(cnt);
      container.appendChild(row);
    });
  }

  function renderLocalInsights() {
    if (!appState) return;
    const data = computeLocalInsightsData(null);

    const summaryEl = document.getElementById('heatmap-summary-text');
    if (data.timeEventsCount < 3) {
      summaryEl.textContent = 'Ainda não há amostra suficiente para identificar faixas horárias predominantes (atual: ' + data.timeEventsCount + ' de pelo menos 3 registros).';
    } else {
      const topSlot = data.timeSlots.slice().sort((a, b) => b.count - a.count)[0];
      const topDays = data.weekdays.slice().sort((a, b) => b.count - a.count).filter((d) => d.count > 0).slice(0, 2);
      const daysStr = topDays.map((d) => d.full).join(' e ');
      summaryEl.textContent = 'Nos seus registros (n = ' + data.timeEventsCount + '), a maior concentração ocorreu entre ' + topSlot.label + (daysStr ? ', principalmente às ' + daysStr + '.' : '.');
    }

    renderHeatBars(
      document.getElementById('heatmap-hours-container'),
      data.timeSlots,
      'Sem registros com horário suficiente para exibir o mapa.'
    );
    renderHeatBars(
      document.getElementById('heatmap-weekdays-container'),
      data.weekdays,
      'Sem registros suficientes por dia da semana.'
    );

    // Relações observadas
    const corrList = document.getElementById('correlations-list');
    corrList.textContent = '';

    function addCorrItem(text) {
      const li = document.createElement('li');
      li.className = 'plain-list-item text-muted';
      li.textContent = text;
      corrList.appendChild(li);
    }

    // Sono x Vontade
    const badSleep = data.sleepGroups.Ruim;
    const betterSleep = data.sleepGroups.Regular.concat(data.sleepGroups.Bom);
    if (badSleep.length >= 2 && betterSleep.length >= 2) {
      addCorrItem(
        'Sono e vontade (padrão observado): nos ' + badSleep.length + ' dias com sono ruim, sua vontade média foi ' + fmtPtNum(avgArr(badSleep)) + '. Nos ' + betterSleep.length + ' dias com sono regular ou bom, foi ' + fmtPtNum(avgArr(betterSleep)) + '.'
      );
    } else {
      addCorrItem('Sono e vontade: ainda não há amostra suficiente (precisa de pelo menos 2 dias com sono ruim e 2 com sono melhor).');
    }

    // Estresse x Vontade
    if (data.stressHigh.length >= 2 && data.stressLow.length >= 2) {
      addCorrItem(
        'Estresse e vontade (nos seus registros): nos ' + data.stressHigh.length + ' dias com estresse alto (6+), a vontade média foi ' + fmtPtNum(avgArr(data.stressHigh)) + '. Nos ' + data.stressLow.length + ' dias com estresse baixo (0 a 4), foi ' + fmtPtNum(avgArr(data.stressLow)) + '.'
      );
    } else {
      addCorrItem('Estresse e vontade: ainda não há amostra suficiente para comparar dias de estresse alto e baixo.');
    }

    // Emoção x Vontade
    const emoEntries = Object.keys(data.emotionGroups)
      .map((k) => ({ emo: k, n: data.emotionGroups[k].length, avg: avgArr(data.emotionGroups[k]) }))
      .filter((e) => e.n >= 2)
      .sort((a, b) => b.avg - a.avg);
    if (emoEntries.length > 0) {
      const topE = emoEntries[0];
      addCorrItem(
        'Estado predominante e vontade (padrão observado): nos ' + topE.n + ' dias marcados como "' + topE.emo + '", a vontade média foi ' + fmtPtNum(topE.avg) + '.'
      );
    } else {
      addCorrItem('Estado predominante e vontade: ainda não há amostra suficiente (ao menos 2 registros no mesmo estado).');
    }

    // Ranking de ações
    const rankList = document.getElementById('actions-ranking-list');
    rankList.textContent = '';
    if (data.rankedActions.length === 0) {
      const li = document.createElement('li');
      li.className = 'plain-list-item text-muted';
      li.textContent = 'Ainda não há travessias suficientes com ação escolhida e intensidade antes/depois para montar o ranking.';
      rankList.appendChild(li);
    } else {
      data.rankedActions.slice(0, 5).forEach((act) => {
        const li = document.createElement('li');
        li.className = 'plain-list-item text-muted tabular';
        const verb = act.avgDrop >= 0 ? 'queda média de ' + fmtPtNum(act.avgDrop) : 'aumento médio de ' + fmtPtNum(Math.abs(act.avgDrop));
        li.textContent = act.label + ': ' + verb + ' pontos em ' + act.n + (act.n === 1 ? ' registro.' : ' registros.');
        rankList.appendChild(li);
      });
    }
  }

  function generateTherapyReportText() {
    if (!appState) return '';
    const selected = {};
    document.querySelectorAll('[data-report-sec]').forEach((cb) => {
      selected[cb.dataset.reportSec] = cb.checked;
    });

    const data = computeLocalInsightsData(30);
    const today = new Date();
    const start30 = new Date(today.getTime() - 29 * 86400000);
    const lines = [];

    lines.push('RESUMO DE REGISTROS PESSOAIS — RETOMANDO O CONTROLE');
    lines.push('Este resumo descreve registros pessoais e não é um diagnóstico.');
    lines.push('------------------------------------------------------------');

    if (selected.period) {
      lines.push('Período analisado: ' + formatDateBr(getLocalDateKey(start30)) + ' a ' + formatDateBr(getLocalDateKey(today)) + ' (últimos 30 dias)');
    }
    if (selected.checkins) {
      lines.push('Check-ins diários registrados: ' + data.checkins.length);
    }
    if (selected.urges) {
      lines.push('Travessias de impulso registradas: ' + data.urges.length);
    }
    if (selected.averages) {
      const avgUrgeC = avgArr(data.checkins.map((c) => c.urge));
      const avgStressC = avgArr(data.checkins.map((c) => c.stress));
      const avgBeforeU = avgArr(data.urges.map((u) => u.intensidadeAntes));
      lines.push('');
      lines.push('MÉDIAS DE INTENSIDADE (0 a 10):');
      lines.push('- Vontade nos check-ins: ' + (avgUrgeC !== null ? fmtPtNum(avgUrgeC) + ' (n = ' + data.checkins.length + ')' : 'sem dados'));
      lines.push('- Estresse nos check-ins: ' + (avgStressC !== null ? fmtPtNum(avgStressC) + ' (n = ' + data.checkins.length + ')' : 'sem dados'));
      lines.push('- Intensidade inicial nas travessias: ' + (avgBeforeU !== null ? fmtPtNum(avgBeforeU) + ' (n = ' + data.urges.length + ')' : 'sem dados'));
    }
    if (selected.hours) {
      lines.push('');
      lines.push('HORÁRIOS MAIS FREQUENTES (n = ' + data.timeEventsCount + '):');
      data.timeSlots.forEach((s) => {
        if (s.count > 0) lines.push('- ' + s.label + ': ' + s.count + ' registro(s)');
      });
      if (data.timeEventsCount === 0) lines.push('- Sem registros no período.');
    }
    if (selected.weekdays) {
      lines.push('');
      lines.push('DISTRIBUIÇÃO POR DIA DA SEMANA:');
      const wdParts = data.weekdays.filter((w) => w.count > 0).map((w) => w.label + ': ' + w.count);
      lines.push(wdParts.length > 0 ? '- ' + wdParts.join(' | ') : '- Sem registros no período.');
    }
    if (selected.triggers) {
      const tCounts = {};
      data.urges.forEach((u) => { if (u.gatilho) tCounts[u.gatilho] = (tCounts[u.gatilho] || 0) + 1; });
      data.lapses.forEach((l) => { if (l.trigger) tCounts[l.trigger] = (tCounts[l.trigger] || 0) + 1; });
      const keys = Object.keys(tCounts).sort((a, b) => tCounts[b] - tCounts[a]);
      lines.push('');
      lines.push('GATILHOS CITADOS:');
      if (keys.length === 0) lines.push('- Nenhum gatilho registrado.');
      else keys.forEach((k) => lines.push('- ' + k + ': ' + tCounts[k] + ' vez(es)'));
    }
    if (selected.deltas) {
      const diffs = data.urges.filter((u) => typeof u.intensidadeDepois === 'number').map((u) => u.intensidadeDepois - u.intensidadeAntes);
      lines.push('');
      lines.push('VARIAÇÃO ANTES / DEPOIS NAS TRAVESSIAS:');
      lines.push(diffs.length > 0 ? '- Variação média: ' + formatVariation(avgArr(diffs)) + ' (n = ' + diffs.length + ')' : '- Sem registros completos antes/depois.');
    }
    if (selected.actions) {
      lines.push('');
      lines.push('AÇÕES QUE MAIS AJUDARAM:');
      if (data.rankedActions.length === 0) {
        lines.push('- Sem amostra suficiente no período.');
      } else {
        data.rankedActions.slice(0, 5).forEach((a) => {
          lines.push('- ' + a.label + ': variação média de ' + fmtPtNum(-a.avgDrop) + ' pts (n = ' + a.n + ')');
        });
      }
    }
    if (selected.lapses) {
      lines.push('');
      lines.push('REVISÕES PÓS-LAPSO (24h): ' + data.lapses.length);
      data.lapses.slice(0, 10).forEach((l) => {
        const det = [l.trigger, l.barrier ? 'barreira: ' + l.barrier : '', l.adjustment ? 'ajuste: ' + l.adjustment : ''].filter(Boolean).join(' | ');
        lines.push('- ' + formatDateBr(l.date) + ': ' + det);
      });
    }
    if (selected.notes) {
      const personal = cleanStr(document.getElementById('therapy-personal-notes').value, 500);
      if (personal) {
        lines.push('');
        lines.push('OBSERVAÇÕES PESSOAIS:');
        lines.push(personal);
      }
    }

    lines.push('');
    lines.push('------------------------------------------------------------');
    lines.push('Gerado localmente em ' + formatDateBr(getLocalDateKey(today)) + '. Este resumo descreve registros pessoais e não é um diagnóstico.');
    return lines.join('\n');
  }

  function renderRegistroTab() {
    if (!appState) return;
    document.getElementById('registro-weekly-text').textContent = computeWeeklyReviewText();
    document.getElementById('review-24h-title').textContent = getGoalCopy(appState.goal).reviewTitle;

    render30DayGridAndClock();
    renderSkillMilestones();
    render14CalendarDaysChart();
    renderLocalInsights();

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

    const hapBtn = document.getElementById('btn-toggle-haptics');
    if (hapBtn) {
      const on = Boolean(appState.hapticsEnabled);
      hapBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      hapBtn.textContent = on ? 'Vibração ligada' : 'Vibração desligada';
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
    if (!allAnswered) {
      showToast('Responda todas as 6 perguntas para ver a leitura educativa.');
      return;
    }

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

  function ensureAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!urgeFlow.audioCtx) urgeFlow.audioCtx = new AudioCtx();
    if (urgeFlow.audioCtx.state === 'suspended') {
      urgeFlow.audioCtx.resume().catch(() => {});
    }
    return urgeFlow.audioCtx;
  }

  function stopAmbientAudio() {
    try {
      if (urgeFlow.ambientSource) {
        urgeFlow.ambientSource.stop();
        urgeFlow.ambientSource.disconnect();
        urgeFlow.ambientSource = null;
      }
      if (urgeFlow.ambientGain) {
        urgeFlow.ambientGain.disconnect();
        urgeFlow.ambientGain = null;
      }
    } catch (_) {
      urgeFlow.ambientSource = null;
      urgeFlow.ambientGain = null;
    }
  }

  function startAmbientAudio(mode) {
    stopAmbientAudio();
    if (mode !== 'rain' && mode !== 'brown') return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const sampleRate = ctx.sampleRate || 44100;
      const bufferLen = sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferLen, sampleRate);
      const data = buffer.getChannelData(0);

      if (mode === 'brown') {
        let lastOut = 0.0;
        for (let i = 0; i < bufferLen; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 2.8;
        }
      } else {
        // Chuva suave (ruído filtrado com leve variação)
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < bufferLen; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          data[i] = (b0 + b1 + b2 + white * 0.02) * 1.4;
        }
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      if (mode === 'brown') {
        filter.type = 'lowpass';
        filter.frequency.value = 340;
      } else {
        filter.type = 'bandpass';
        filter.frequency.value = 1100;
        filter.Q.value = 0.55;
      }

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(mode === 'brown' ? 0.14 : 0.09, ctx.currentTime + 0.4);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      urgeFlow.ambientSource = src;
      urgeFlow.ambientGain = gain;
    } catch (_) {}
  }

  function playGentleTone(freq) {
    if (urgeFlow.audioMode !== 'tone') return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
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
      const minsLbl = Math.round(urgeFlow.durationSec / 60);
      document.getElementById('urge-step-2-title').textContent = 'Fique aqui por ' + minsLbl + (minsLbl === 1 ? ' minuto' : ' minutos');
      startUrgeTimer();
    } else {
      stopUrgeTimerLoops();
      stopAmbientAudio();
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
    urgeFlow.durationSec = VALID_URGE_DURATIONS.includes(opts.durationSec) ? opts.durationSec : URGE_DURATION_SEC;
    urgeFlow.remainingSec = urgeFlow.durationSec;
    urgeFlow.breathElapsedSec = 0;
    urgeFlow.quickActionIdx = -1;
    urgeFlow.chosenAction = null;
    urgeFlow.lastAnnouncedBucket = null;
    urgeFlow.lastPhase = null;

    // Reset controles passo 1
    const beforeSlider = document.getElementById('urge-intensity-before');
    beforeSlider.value = urgeFlow.intensityBefore !== null ? String(urgeFlow.intensityBefore) : '5';
    document.getElementById('urge-intensity-before-val').textContent = urgeFlow.intensityBefore !== null ? urgeFlow.intensityBefore + '/10' : '—';
    document.getElementById('btn-urge-to-2').disabled = false;

    // Reset áudio (inicia apenas após ação do usuário) e haptics
    urgeFlow.audioMode = 'off';
    stopAmbientAudio();
    document.querySelectorAll('[data-audio-mode]').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.audioMode === 'off' ? 'true' : 'false');
    });
    urgeFlow.hapticsActive = Boolean(!urgeFlow.withoutUnlock && isUnlocked && appState && appState.hapticsEnabled);
    const hapUrgeBtn = document.getElementById('btn-urge-haptics');
    hapUrgeBtn.setAttribute('aria-pressed', urgeFlow.hapticsActive ? 'true' : 'false');
    hapUrgeBtn.textContent = urgeFlow.hapticsActive ? 'Vibração: ligada' : 'Vibração: desligada';

    // Lembrete do eu lúcido (nunca exibir quando bloqueado sem PIN)
    const showLucid = Boolean(!urgeFlow.withoutUnlock && isUnlocked && appState && appState.lucidNote && appState.lucidNote.text && appState.lucidNote.showInUrge);
    [1, 2].forEach((n) => {
      const box = document.getElementById('urge-lucid-box-' + n);
      const txt = document.getElementById('urge-lucid-text-' + n);
      if (showLucid) {
        txt.textContent = appState.lucidNote.text;
        box.classList.remove('hidden');
      } else {
        box.classList.add('hidden');
      }
    });

    // Reset duração (padrão 3 min)
    document.querySelectorAll('[data-urge-duration]').forEach((b) => {
      b.setAttribute('aria-pressed', Number(b.dataset.urgeDuration) === urgeFlow.durationSec ? 'true' : 'false');
    });

    // Reset passo 3 e 4
    document.querySelectorAll('[data-urge-trigger]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    document.getElementById('urge-plan-suggestion-box').classList.add('hidden');
    document.getElementById('urge-quick-action-text').classList.add('hidden');
    document.getElementById('urge-quick-action-text').textContent = '';
    document.getElementById('btn-urge-swap-action').classList.add('hidden');
    const drawPersBtn = document.getElementById('btn-urge-draw-personal');
    if (!urgeFlow.withoutUnlock && isUnlocked && appState && (appState.personalActivities || []).length > 0) {
      drawPersBtn.classList.remove('hidden');
    } else {
      drawPersBtn.classList.add('hidden');
    }

    document.getElementById('urge-intensity-after').value = '5';
    document.getElementById('urge-intensity-after-val').textContent = '—';
    document.querySelectorAll('[data-urge-outcome]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    document.getElementById('btn-urge-save').disabled = false;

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
      const doneMins = Math.round(urgeFlow.durationSec / 60);
      document.getElementById('urge-timer-sr').textContent = 'Tempo de ' + doneMins + (doneMins === 1 ? ' minuto concluído.' : ' minutos concluído.');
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
      if (urgeFlow.hapticsActive) {
        DeviceBridge.triggerHapticTransition();
      }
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
        stopAmbientAudio();
        playGentleTone(392);
        const mDone = Math.round(urgeFlow.durationSec / 60);
        document.getElementById('urge-breath-cue').textContent = mDone + (mDone === 1 ? ' minuto concluído' : ' minutos concluídos');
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
      if (urgeFlow.audioMode === 'rain' || urgeFlow.audioMode === 'brown') {
        startAmbientAudio(urgeFlow.audioMode);
      }
      urgeFlow.waveRafId = requestAnimationFrame(animateBreathingWave);
    } else {
      urgeFlow.isPaused = true;
      stopAmbientAudio();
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
    document.getElementById('btn-urge-save').disabled = false;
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
      duracaoEscolhidaSeg: urgeFlow.durationSec,
      acaoEscolhida: urgeFlow.chosenAction,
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
      urgeFlow.durationSec = URGE_DURATION_SEC;
      urgeFlow.remainingSec = URGE_DURATION_SEC;
      urgeFlow.breathElapsedSec = 0;
      document.getElementById('urge-intensity-after').value = '5';
      document.getElementById('urge-intensity-after-val').textContent = '—';
      document.querySelectorAll('[data-urge-outcome]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      document.getElementById('btn-urge-save').disabled = false;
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
    stopAmbientAudio();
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
    if (params.get('modo') === 'impulso' || window.location.hash === '#impulso') {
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
    document.getElementById('btn-ob-next-1').disabled = false;
    document.getElementById('btn-ob-window-toggle').setAttribute('aria-pressed', 'false');
    document.getElementById('btn-ob-window-toggle').textContent = 'Deixar desligado por enquanto';
    document.getElementById('ob-window-times').classList.add('hidden');
    openDialog('onboarding-modal', { allowEscape: false });
  }

  function bindEvents() {
    document.addEventListener('keydown', handleGlobalKeydown);

    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#impulso') {
        openUrgeFlow({ withoutUnlock: !isUnlocked });
        try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
      }
    });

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
      document.getElementById('btn-save-wl').disabled = false;
    });
    bindSlider('wl-like', 'wl-like-val', (v) => {
      wantLikeDraft.like = v;
      document.getElementById('btn-save-wl').disabled = false;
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
        const missing = [];
        if (!checkinDraft.sleep) missing.push('sono');
        if (!checkinDraft.emotion) missing.push('estado');
        if (checkinDraft.stress === null) missing.push('estresse');
        if (checkinDraft.urge === null) missing.push('vontade');
        if (!checkinDraft.outcome) missing.push('resultado do dia');
        showToast('Falta preencher: ' + missing.join(', ') + '.');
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

      const addSocialBtn = e.target.closest('[data-add-social-plan]');
      if (addSocialBtn) {
        const tid = addSocialBtn.dataset.addSocialPlan;
        const tpl = SOCIAL_PLAN_TEMPLATES.find((t) => t.id === tid);
        if (tpl) {
          appState.plans.unshift({
            id: makeId('pln'),
            trigger: tpl.trigger,
            ifText: tpl.ifText,
            thenText: tpl.thenText,
            active: true,
            isSuggestion: false
          });
          persistState();
          renderAllViews();
          showToast('Plano para redes sociais adicionado.');
        }
        return;
      }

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

      const editActvBtn = e.target.closest('[data-edit-activity-id]');
      if (editActvBtn) {
        const id = editActvBtn.dataset.editActivityId;
        const item = appState.personalActivities.find((x) => x.id === id);
        if (item) {
          editingActivityId = id;
          const inp = document.getElementById('personal-activity-input');
          inp.value = item.text;
          inp.focus();
          renderPersonalActivities();
        }
        return;
      }

      const delActvBtn = e.target.closest('[data-delete-activity-id]');
      if (delActvBtn) {
        const id = delActvBtn.dataset.deleteActivityId;
        appState.personalActivities = appState.personalActivities.filter((x) => x.id !== id);
        if (editingActivityId === id) editingActivityId = null;
        persistState();
        renderPersonalActivities();
        showToast('Atividade excluída.');
        return;
      }

      const delPreBtn = e.target.closest('[data-delete-pretrigger-id]');
      if (delPreBtn) {
        const id = delPreBtn.dataset.deletePretriggerId;
        appState.preTriggers = appState.preTriggers.filter((x) => x.id !== id);
        persistState();
        renderPreTriggers();
        showToast('Pré-gatilho excluído.');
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

    document.getElementById('btn-urge-to-2').addEventListener('click', () => {
      if (urgeFlow.intensityBefore === null) {
        showToast('Marque a intensidade (arraste o controle ou toque em Marcar 5).');
        return;
      }
      setUrgeStep(2);
    });
    document.getElementById('btn-urge-pause').addEventListener('click', () => toggleUrgePause());
    document.getElementById('urge-audio-group').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-audio-mode]');
      if (!btn) return;
      const mode = btn.dataset.audioMode;
      urgeFlow.audioMode = mode;
      document.querySelectorAll('[data-audio-mode]').forEach((b) => {
        b.setAttribute('aria-pressed', b.dataset.audioMode === mode ? 'true' : 'false');
      });
      if (mode === 'rain' || mode === 'brown') {
        if (!urgeFlow.isPaused) startAmbientAudio(mode);
      } else {
        stopAmbientAudio();
        if (mode === 'tone') playGentleTone(330);
      }
    });

    document.getElementById('btn-urge-haptics').addEventListener('click', (e) => {
      urgeFlow.hapticsActive = !urgeFlow.hapticsActive;
      e.currentTarget.setAttribute('aria-pressed', urgeFlow.hapticsActive ? 'true' : 'false');
      e.currentTarget.textContent = urgeFlow.hapticsActive ? 'Vibração: ligada' : 'Vibração: desligada';
      if (urgeFlow.hapticsActive) DeviceBridge.triggerHapticTransition();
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
    document.getElementById('btn-urge-save').addEventListener('click', () => {
      if (urgeFlow.intensityAfter === null) {
        showToast('Marque a intensidade agora (ou toque em Marcar 5).');
        return;
      }
      if (!urgeFlow.outcome) {
        showToast('Escolha o próximo passo antes de salvar.');
        return;
      }
      saveUrgeEventRecord(false);
    });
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
      if (!appState) return;
      if (wantLikeDraft.want === null || wantLikeDraft.like === null) {
        showToast('Marque os dois valores (Querer e Gostar) antes de registrar.');
        return;
      }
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
      document.getElementById('btn-save-wl').disabled = false;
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
      document.getElementById('btn-eval-triage').disabled = false;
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
        message: 'Todos os registros, planos e configurações deste navegador serão apagados permanentemente. Aguarde a contagem voluntária ou exporte um backup antes.',
        okLabel: 'Apagar tudo',
        offerExport: true,
        requirePin: true,
        delaySec: 5,
        showPlanReminder: true,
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
      if (!onboardingDraft.goal) {
        showToast('Escolha uma opção acima para continuar.');
        return;
      }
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
      clearConfirmDelay();
      confirmCallback = null;
      confirmRequirePin = false;
      closeDialog('confirm-modal');
    });
    document.getElementById('btn-confirm-ok').addEventListener('click', async () => {
      if (confirmRequirePin) {
        const secret = document.getElementById('confirm-pin-input').value;
        const errEl = document.getElementById('confirm-pin-error');
        if (!secret) {
          errEl.textContent = 'Digite seu PIN ou frase-senha para confirmar.';
          errEl.classList.remove('hidden');
          return;
        }
        try {
          const envStr = localStorage.getItem(ENCRYPTED_KEY);
          await decryptEnvelope(envStr, secret);
          errEl.classList.add('hidden');
        } catch (_) {
          errEl.textContent = 'PIN ou frase-senha incorreto.';
          errEl.classList.remove('hidden');
          return;
        }
      }
      clearConfirmDelay();
      const cb = confirmCallback;
      confirmCallback = null;
      confirmRequirePin = false;
      closeDialog('confirm-modal');
      if (cb) cb();
    });
    // Fase 1: Pacto de 24 horas
    document.getElementById('pact-action-group').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pact-action]');
      if (!btn) return;
      pactDraftAction = btn.dataset.pactAction;
      document.querySelectorAll('[data-pact-action]').forEach((b) => {
        b.setAttribute('aria-pressed', b.dataset.pactAction === pactDraftAction ? 'true' : 'false');
      });
      document.getElementById('btn-activate-pact').disabled = false;
    });

    document.getElementById('btn-activate-pact').addEventListener('click', () => {
      if (!appState) return;
      if (!pactDraftAction) {
        showToast('Escolha uma ação acima antes de ativar o pacto.');
        return;
      }
      const now = Date.now();
      appState.dailyPact = {
        active: true,
        ts: now,
        expiresAt: now + 24 * 3600 * 1000,
        action: pactDraftAction
      };
      pactDraftAction = null;
      document.querySelectorAll('[data-pact-action]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      persistState();
      renderDailyPact();
      showToast('Pacto de 24 horas ativado.');
    });

    document.getElementById('btn-clear-pact').addEventListener('click', () => {
      if (!appState) return;
      appState.dailyPact = null;
      persistState();
      renderDailyPact();
      showToast('Pacto encerrado.');
    });

    // Fase 1: Relógio opcional em Registro
    document.getElementById('btn-toggle-clock').addEventListener('click', () => {
      if (!appState) return;
      appState.showEpisodeClock = !appState.showEpisodeClock;
      persistState();
      render30DayGridAndClock();
    });

    // Fase 1: Duração de 1, 3 ou 5 minutos no passo 1
    document.getElementById('urge-duration-group').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-urge-duration]');
      if (!btn) return;
      const sec = Number(btn.dataset.urgeDuration);
      if (!VALID_URGE_DURATIONS.includes(sec)) return;
      urgeFlow.durationSec = sec;
      urgeFlow.remainingSec = sec;
      document.querySelectorAll('[data-urge-duration]').forEach((b) => {
        b.setAttribute('aria-pressed', Number(b.dataset.urgeDuration) === sec ? 'true' : 'false');
      });
    });

    // Fase 1: Botão "Me dê uma ação agora" e trocar sugestão no passo 3
    function showNextQuickAction() {
      urgeFlow.quickActionIdx = (urgeFlow.quickActionIdx + 1) % QUICK_MICRO_ACTIONS.length;
      const act = QUICK_MICRO_ACTIONS[urgeFlow.quickActionIdx];
      urgeFlow.chosenAction = act;
      const txtEl = document.getElementById('urge-quick-action-text');
      txtEl.textContent = act;
      txtEl.classList.remove('hidden');
      document.getElementById('btn-urge-swap-action').classList.remove('hidden');
    }

    document.getElementById('btn-urge-give-action').addEventListener('click', showNextQuickAction);
    document.getElementById('btn-urge-swap-action').addEventListener('click', showNextQuickAction);
    document.getElementById('btn-urge-draw-personal').addEventListener('click', () => {
      if (urgeFlow.withoutUnlock || !isUnlocked || !appState || !appState.personalActivities.length) return;
      const items = appState.personalActivities;
      const pick = items[Math.floor(Math.random() * items.length)];
      urgeFlow.chosenAction = pick.text;
      const txtEl = document.getElementById('urge-quick-action-text');
      txtEl.textContent = 'Da sua lista: ' + pick.text;
      txtEl.classList.remove('hidden');
    });

    // Fase 1: Lista pessoal "O que fazer agora"
    document.querySelectorAll('[data-activity-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('personal-activity-input').value = btn.dataset.activityPreset;
        document.getElementById('personal-activity-input').focus();
      });
    });

    document.getElementById('personal-activity-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!appState) return;
      const input = document.getElementById('personal-activity-input');
      const txt = cleanStr(input.value, 100);
      if (!txt) {
        showToast('Escreva uma atividade offline.');
        return;
      }
      if (editingActivityId) {
        const target = appState.personalActivities.find((a) => a.id === editingActivityId);
        if (target) target.text = txt;
        editingActivityId = null;
        showToast('Atividade atualizada.');
      } else {
        if (appState.personalActivities.length >= 5) {
          showToast('Você pode manter até 5 atividades na lista.');
          return;
        }
        appState.personalActivities.push({ id: makeId('atv'), text: txt });
        showToast('Atividade adicionada.');
      }
      input.value = '';
      persistState();
      renderPersonalActivities();
    });

    document.getElementById('btn-draw-activity').addEventListener('click', () => {
      if (!appState || !appState.personalActivities.length) return;
      const items = appState.personalActivities;
      const pick = items[Math.floor(Math.random() * items.length)];
      document.getElementById('drawn-activity-text').textContent = pick.text;
      document.getElementById('drawn-activity-box').classList.remove('hidden');
    });

    // Fase 1: Detector de pré-gatilho
    document.getElementById('pre-trigger-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!appState) return;
      const behavior = cleanStr(document.getElementById('pre-trigger-behavior').value, 120);
      const action = cleanStr(document.getElementById('pre-trigger-action').value, 160);
      if (!behavior || !action) {
        showToast('Informe a ação preventiva.');
        return;
      }
      appState.preTriggers.unshift({ id: makeId('pre'), behavior: behavior, action: action });
      document.getElementById('pre-trigger-action').value = '';
      persistState();
      renderPreTriggers();
      showToast('Pré-gatilho adicionado.');
    });
    // Fase 2: Trilha guiada de 7 dias
    function advanceGuidedTrack(completed) {
      if (!appState) return;
      const gt = appState.guidedTrack;
      if (completed && !gt.completedDays.includes(gt.currentDay)) {
        gt.completedDays.push(gt.currentDay);
      } else if (!completed && !gt.skippedDays.includes(gt.currentDay)) {
        gt.skippedDays.push(gt.currentDay);
      }
      if (gt.currentDay < 7) {
        gt.currentDay++;
      } else {
        gt.collapsed = true;
      }
      persistState();
      renderGuidedTrack();
    }

    document.getElementById('btn-track-do').addEventListener('click', () => {
      advanceGuidedTrack(true);
      showToast('Passo da trilha marcado como praticado.');
    });
    document.getElementById('btn-track-skip').addEventListener('click', () => {
      advanceGuidedTrack(false);
    });
    document.getElementById('btn-track-later').addEventListener('click', () => {
      if (!appState) return;
      appState.guidedTrack.collapsed = true;
      persistState();
      renderGuidedTrack();
    });
    document.getElementById('btn-track-reopen').addEventListener('click', () => {
      if (!appState) return;
      appState.guidedTrack.collapsed = false;
      if (appState.guidedTrack.completedDays.length >= 7) {
        appState.guidedTrack.currentDay = 1;
        appState.guidedTrack.completedDays = [];
        appState.guidedTrack.skippedDays = [];
      }
      persistState();
      renderGuidedTrack();
    });

    // Fase 2: Lembrete do eu lúcido
    document.getElementById('lucid-note-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!appState) return;
      const txt = cleanStr(document.getElementById('lucid-note-input').value, 280);
      if (!txt) {
        showToast('Escreva uma frase antes de salvar.');
        return;
      }
      appState.lucidNote.text = txt;
      persistState();
      renderLucidNote();
      showToast('Lembrete salvo.');
    });

    document.getElementById('btn-lucid-toggle-vis').addEventListener('click', () => {
      if (!appState) return;
      appState.lucidNote.showInUrge = !appState.lucidNote.showInUrge;
      persistState();
      renderLucidNote();
    });

    document.getElementById('btn-lucid-delete').addEventListener('click', () => {
      if (!appState) return;
      appState.lucidNote = { text: '', showInUrge: true };
      document.getElementById('lucid-note-input').value = '';
      persistState();
      renderLucidNote();
      showToast('Lembrete excluído.');
    });

    // Fase 2: Resumo para terapia
    document.getElementById('btn-generate-therapy').addEventListener('click', () => {
      const report = generateTherapyReportText();
      const out = document.getElementById('therapy-report-output');
      out.textContent = report;
      out.classList.remove('hidden');
      document.getElementById('print-report-sheet').textContent = report;
      document.getElementById('btn-copy-therapy').classList.remove('hidden');
      document.getElementById('btn-download-therapy').classList.remove('hidden');
      document.getElementById('btn-print-therapy').classList.remove('hidden');
      showToast('Resumo gerado localmente.');
    });

    document.getElementById('btn-copy-therapy').addEventListener('click', async () => {
      const txt = document.getElementById('therapy-report-output').textContent;
      if (!txt) return;
      try {
        await navigator.clipboard.writeText(txt);
        showToast('Resumo copiado.');
      } catch (_) {
        showToast('Não foi possível copiar automaticamente. Use Baixar .txt.');
      }
    });

    document.getElementById('btn-download-therapy').addEventListener('click', () => {
      const txt = document.getElementById('therapy-report-output').textContent;
      if (!txt) return;
      const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'resumo-terapia-30d-' + getLocalDateKey() + '.txt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Resumo salvo em .txt.');
    });

    document.getElementById('btn-print-therapy').addEventListener('click', () => {
      const txt = document.getElementById('therapy-report-output').textContent;
      if (!txt) return;
      document.getElementById('print-report-sheet').textContent = txt;
      window.print();
    });

    // Fase 3: Preferência global de Haptics em Mais
    document.getElementById('btn-toggle-haptics').addEventListener('click', () => {
      if (!appState) return;
      appState.hapticsEnabled = !appState.hapticsEnabled;
      persistState();
      renderMaisTab();
      if (appState.hapticsEnabled) DeviceBridge.triggerHapticTransition();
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
    DeviceBridge.initNativeListeners();

    const paramsOnBoot = new URLSearchParams(window.location.search);
    const shortcutUrge = paramsOnBoot.get('modo') === 'impulso' || window.location.hash === '#impulso';

    const encrypted = localStorage.getItem(ENCRYPTED_KEY);
    if (encrypted) {
      isPinProtected = true;
      isUnlocked = false;
      openDialog('pin-unlock-modal', { allowEscape: false });
      if (shortcutUrge) {
        openUrgeFlow({ withoutUnlock: true });
      }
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

  // Service Worker: apenas no navegador (PWA). No APK nativo (Capacitor), desregistrar e limpar caches antigos.
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      if (DeviceBridge.isNative()) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
          const hadReg = regs.length > 0;
          Promise.all(regs.map((r) => r.unregister())).then(() => {
            if (window.caches && typeof window.caches.keys === 'function') {
              window.caches.keys().then((keys) => Promise.all(keys.map((k) => window.caches.delete(k)))).catch(() => {});
            }
            if (hadReg && navigator.serviceWorker.controller && !sessionStorage.getItem('rc_sw_purged')) {
              sessionStorage.setItem('rc_sw_purged', '1');
              window.location.reload();
            }
          });
        }).catch(() => {});
      } else {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
    });
  }
})();
