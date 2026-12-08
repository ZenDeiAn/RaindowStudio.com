// ─────────────────────────────────────────────────────────────
//  站点资料（名字、简介、社交账号、近况、游戏）
//  改这里就能更新网站上对应的文字，不需要碰其他代码。
//  三种语言：ko 韩文 / en 英文 / zh 中文
// ─────────────────────────────────────────────────────────────
import type { Localized } from '../src/lib/types';

export interface Game {
  id: string;
  name: string;
  status: 'live' | 'dev';
  platform: string;
  /** key of an image in content/media/posts/<coverCollection>.json */
  cover?: { collection: string; key: string; pixelated?: boolean };
  description: Localized;
  playUrl?: string;
  postSlug?: string;
  privacyUrl: string;
  supportUrl?: string;
}

export interface NowItem {
  emoji: string;
  label: Localized;
  value: Localized;
}

export interface Pillar {
  id: 'game' | 'photo' | 'story' | 'ai';
  /** slug from content/generated/emoji.json */
  emoji: string;
  color: string;
  title: Localized;
  hero: Localized;
  blurb: Localized;
  skills: Localized<string[]>;
  tags: string[];
  href: string;
  cta: Localized;
}

export interface FlowStep {
  emoji: string;
  title: Localized;
  tools: string[];
  text: Localized;
}

export const site = {
  url: 'https://raindowstudio.com',
  brand: 'DeiAn',
  name: { ko: '대안', en: 'DeiAn', zh: '大安' } satisfies Localized,
  altNames: { ko: 'DeiAn · 大安', en: '대안 · 大安', zh: 'DeiAn · 대안' } satisfies Localized,
  hello: { ko: '안녕하세요, 저는', en: "Hi, I'm", zh: '你好，我是' } satisfies Localized,
  email: 'zendeian@raindowstudio.com',
  timezone: 'Asia/Seoul',

  /** 首页打字机轮播的四个身份 —— 与下面 pillars 一一对应 */
  tagline: {
    ko: '게임 · 사진 · 이야기 · AI',
    en: 'Games · Photos · Stories · AI',
    zh: '游戏 · 摄影 · 故事 · AI',
  } satisfies Localized,

  intro: {
    ko: '게임을 만들고, 사진을 찍고, 이야기를 짓고, AI와 함께 일합니다. 이곳은 그 네 가지가 한자리에 모이는 제 작업 노트예요.',
    en: 'I make games, take photos, forge stories and build with AI. This is my notebook — the one place where all four meet.',
    zh: '做游戏、拍照片、写故事，也和 AI 一起工作。这里是我的创作笔记，四件事在这里汇合。',
  } satisfies Localized,

  /** SEO / 分享预览用的默认描述 */
  description: {
    ko: '대안(DeiAn)의 개인 블로그 — 게임 개발, 사진, 이야기, 그리고 AI 워크플로우.',
    en: 'DeiAn’s personal blog — game development, photography, storytelling and AI workflows.',
    zh: '大安（DeiAn）的个人博客 —— 游戏开发、摄影、故事创作与 AI 工作流。',
  } satisfies Localized,

  instagram: {
    handle: 'd3ian2en',
    url: 'https://www.instagram.com/d3ian2en/',
    bio: {
      ko: '빛과 그림자, 그리고 게임 개발 책상 너머의 일상.',
      en: 'Light, shadows, and life beyond the game-dev desk.',
      zh: '光与影，以及游戏开发桌之外的日常。',
    } satisfies Localized,
  },

  youtube: {
    name: 'Storyforge',
    handle: '@Storyforge_Rd',
    url: 'https://www.youtube.com/@Storyforge_Rd',
    channelId: 'UCmklVlZlqnKUckuGB8Q-2sg',
    blurb: {
      ko: '이야기를 만드는 채널',
      en: 'A channel where stories are forged',
      zh: '锻造故事的频道',
    } satisfies Localized,
    /** Studio 页「影像创作」卡片 */
    series: ['阙中人', 'The Ashen Crown'],
    description: {
      ko: '무협 시리즈 〈阙中人〉과 판타지 시리즈 〈The Ashen Crown〉을 연재하는 YouTube 채널. 세계관과 이야기를 직접 쓰고, Seedance로 장면을 만들어 편집합니다.',
      en: 'My YouTube channel for two serials: the wuxia drama 阙中人 (Que Zhong Ren) and the fantasy series The Ashen Crown. I write the world and the story, generate scenes with Seedance and edit them myself.',
      zh: '连载武侠短剧《阙中人》和奇幻系列《The Ashen Crown》的 YouTube 频道。世界观和故事由我自己写，用 Seedance 生成画面，再亲手剪辑。',
    } satisfies Localized,
    tools: ['Storytelling', 'Seedance', 'Editing'],
  },

  /** 首页「近况」格子轮播的内容 —— 随时改。emoji 见 content/generated/emoji.json */
  now: [
    {
      emoji: 'hammer-and-wrench',
      label: { ko: '만드는 중', en: 'Building', zh: '正在做' },
      value: { ko: '이 웹사이트 v2', en: 'This website, v2', zh: '这个网站 v2' },
    },
    {
      emoji: 'camera-with-flash',
      label: { ko: '촬영 중', en: 'Shooting', zh: '正在拍' },
      value: { ko: '빛과 그림자, 제품 사진', en: 'Light, shadows & product shots', zh: '光影与产品摄影' },
    },
    {
      emoji: 'clapper-board',
      label: { ko: '업로드 중', en: 'Uploading', zh: '正在更新' },
      value: { ko: '阙中人 EP1 · Storyforge', en: '阙中人 EP1 · Storyforge', zh: '《阙中人》第 1 集 · Storyforge' },
    },
    {
      emoji: 'video-game',
      label: { ko: '개발 중', en: 'In development', zh: '开发中' },
      value: { ko: 'Love Me Love My Hair', en: 'Love Me Love My Hair', zh: 'Love Me Love My Hair' },
    },
  ] satisfies NowItem[],

  /**
   * 四个同等重要的身份（首页四格 + 关于页）。顺序就是显示顺序。
   * hero = 首页打字机里的短句；skills = 关于页的清单；tags = 小标签。
   */
  pillars: [
    {
      id: 'game',
      emoji: 'alien-monster',
      color: '#962fbf',
      title: { ko: '게임 개발', en: 'Game dev', zh: '游戏开发' },
      hero: { ko: '게임을 만들고', en: 'make games', zh: '做游戏' },
      blurb: {
        ko: '1인 스튜디오 Raindow Studio에서 Unity로 기획부터 출시까지 혼자 만듭니다.',
        en: 'At Raindow Studio, my one-person studio, I take Unity games from idea to store release.',
        zh: '在一人工作室 Raindow Studio，用 Unity 把游戏从点子一路做到上架。',
      },
      skills: {
        ko: ['Unity 게임 기획 · 개발 · 출시', '프론트엔드 개발 및 백엔드 연동', '네트워크 통신 아키텍처 및 구현', '코드 성능 및 메모리 최적화', 'PS / Blender 리소스 편집, VFX 제작'],
        en: ['Unity games, from design to release', 'Frontend development & backend integration', 'Network communication architecture', 'Code performance & memory optimization', 'Photoshop / Blender assets and VFX'],
        zh: ['Unity 游戏策划 · 开发 · 上架', '前端开发与后端联动', '网络通讯架构与实现', '代码性能与内存优化', 'PS / Blender 美术资源与特效制作'],
      },
      tags: ['Unity', 'C#', 'C++', 'HybridCLR', 'Blender'],
      href: '/studio',
      cta: { ko: '스튜디오 보기', en: 'See the studio', zh: '看看工作室' },
    },
    {
      id: 'photo',
      emoji: 'camera-with-flash',
      color: '#d62976',
      title: { ko: '사진', en: 'Photography', zh: '摄影' },
      hero: { ko: '사진을 찍고', en: 'take photos', zh: '拍照片' },
      blurb: {
        ko: '빛과 그림자를 따라 걷습니다. 거리와 여행, 그리고 첫 제품 촬영까지.',
        en: 'I follow light and shadow — streets, travels and, lately, my first product shoot.',
        zh: '追着光和影走：街头、旅行，还有第一次产品拍摄。',
      },
      skills: {
        ko: ['거리 · 여행 스냅', '카페 제품 촬영 (CafeVersion)', 'Photoshop 보정 및 리터칭'],
        en: ['Street & travel snapshots', 'Café product photography (CafeVersion)', 'Photoshop editing & retouching'],
        zh: ['街头 · 旅行随拍', '咖啡店产品摄影（CafeVersion）', 'Photoshop 调色与修图'],
      },
      tags: ['Street', 'Travel', 'Product', 'Photoshop'],
      href: '/gallery',
      cta: { ko: '갤러리 보기', en: 'Open the gallery', zh: '打开相册' },
    },
    {
      id: 'story',
      emoji: 'dragon',
      color: '#fa7e1e',
      title: { ko: '이야기 · 영상', en: 'Story & video', zh: '故事与视频' },
      hero: { ko: '이야기를 짓고', en: 'forge stories', zh: '写故事' },
      blurb: {
        ko: 'YouTube 채널 Storyforge에서 무협 시리즈 阙中人과 판타지 시리즈 The Ashen Crown을 만들고 있어요.',
        en: 'On my YouTube channel Storyforge I’m forging two serials: the wuxia drama 阙中人 and the fantasy series The Ashen Crown.',
        zh: '在 YouTube 频道 Storyforge 上制作武侠短剧《阙中人》和奇幻系列《The Ashen Crown》。',
      },
      skills: {
        ko: ['판타지 세계관 · 스토리 기획', 'Seedance 장면 생성과 영상 편집', '4개 국어 로컬라이제이션 (중 · 영 · 일 · 한)'],
        en: ['Fantasy worldbuilding & story design', 'Scene generation with Seedance, video editing', 'Localization in 4 languages (CN / EN / JP / KR)'],
        zh: ['奇幻世界观与剧情策划', '用 Seedance 生成画面、剪辑视频', '中英日韩四国语言本地化'],
      },
      tags: ['YouTube', 'Seedance', 'Storytelling'],
      href: 'https://www.youtube.com/@Storyforge_Rd',
      cta: { ko: '채널 보기', en: 'Watch the channel', zh: '去看频道' },
    },
    {
      id: 'ai',
      emoji: 'robot',
      color: '#4f5bd5',
      title: { ko: 'AI 워크플로우', en: 'AI workflow', zh: 'AI 工作流' },
      hero: { ko: 'AI와 함께 일합니다', en: 'build with AI', zh: '和 AI 一起干活' },
      blurb: {
        ko: 'Claude Code · Codex로 코드를 쓰고, MCP로 도구를 잇고, Seedance로 장면을 만듭니다.',
        en: 'Claude Code and Codex write code with me, MCP wires in my tools, Seedance renders scenes.',
        zh: '用 Claude Code、Codex 写代码，用 MCP 串起工具，用 Seedance 生成画面。',
      },
      skills: {
        ko: ['Claude Code · Codex로 게임 · 웹 코드 작성 (이 사이트 포함)', 'MCP로 Unity 에디터 · 브라우저 자동화', 'Seedance로 Storyforge 장면 생성', '게임용 AI 아트 리소스 제작'],
        en: ['Game & web code with Claude Code and Codex (this site included)', 'Unity editor & browser automation over MCP', 'Storyforge scenes generated with Seedance', 'AI-assisted art assets for games'],
        zh: ['用 Claude Code · Codex 写游戏和网页代码（包括这个网站）', '通过 MCP 自动化 Unity 编辑器与浏览器', '用 Seedance 生成 Storyforge 画面', 'AI 辅助制作游戏美术资源'],
      },
      tags: ['Claude Code', 'Codex', 'MCP', 'Seedance'],
      href: '/about#ai',
      cta: { ko: '작업 방식 보기', en: 'See how I work', zh: '看我怎么用' },
    },
  ] satisfies Pillar[],

  /** 关于页「和 AI 一起工作」的流程，每一步可点开 */
  aiFlow: [
    {
      emoji: 'light-bulb',
      title: { ko: '아이디어', en: 'Idea', zh: '点子' },
      tools: ['Claude Code'],
      text: {
        ko: '머릿속 아이디어를 Claude와 대화하며 요구사항과 설계 문서로 정리해요. 결정은 제가, 정리는 함께.',
        en: 'I talk ideas through with Claude until they become requirements and a design doc. I decide; we write it down together.',
        zh: '把脑子里的点子和 Claude 聊清楚，整理成需求和设计文档。拍板的是我，整理一起来。',
      },
    },
    {
      emoji: 'robot',
      title: { ko: '코드', en: 'Code', zh: '写代码' },
      tools: ['Claude Code', 'Codex'],
      text: {
        ko: 'Unity C# 게임 코드도, 이 사이트 같은 웹 코드도 함께 쓰고 리뷰해요. 큰 일은 여러 에이전트에게 나눠 동시에 진행합니다.',
        en: 'Game code in Unity C# and web code like this site, written and reviewed together. Big jobs get split across parallel agents.',
        zh: 'Unity C# 游戏代码、这个网站这样的网页代码，一起写一起审；大活儿拆给多个代理并行完成。',
      },
    },
    {
      emoji: 'mechanical-arm',
      title: { ko: '연결', en: 'Connect', zh: '连接工具' },
      tools: ['MCP', 'Unity', 'Browser'],
      text: {
        ko: 'MCP로 Claude를 Unity 에디터와 브라우저에 연결해, 씬 편집부터 결과 확인까지 직접 하게 해요.',
        en: 'MCP plugs Claude into the Unity editor and the browser, so it can edit scenes and check its own work.',
        zh: '通过 MCP 把 Claude 接进 Unity 编辑器和浏览器，让它直接改场景、自己检查结果。',
      },
    },
    {
      emoji: 'clapper-board',
      title: { ko: '창작', en: 'Create', zh: '创作' },
      tools: ['Seedance', 'AI art'],
      text: {
        ko: 'Storyforge 영상의 장면은 Seedance로 생성하고, 게임용 아트 리소스도 AI로 초안을 잡아요.',
        en: 'Seedance generates scenes for Storyforge videos; AI also drafts art assets for my games.',
        zh: 'Storyforge 视频的画面用 Seedance 生成，游戏美术资源也先用 AI 出草稿。',
      },
    },
    {
      emoji: 'rocket',
      title: { ko: '출시', en: 'Ship', zh: '发布' },
      tools: ['Netlify', 'Google Play', 'YouTube'],
      text: {
        ko: '테스트하고, 미리보기로 확인하고, 제가 OK 하면 출시. 그리고 다시 처음으로.',
        en: 'Test, check a preview, ship once I say OK — then loop back to the start.',
        zh: '测试、看预览，我点头了再发布——然后回到第一步。',
      },
    },
  ] satisfies FlowStep[],

  interests: [
    { label: 'Music', emoji: 'musical-notes' },
    { label: 'Guitar', emoji: 'guitar' },
    { label: 'Steam', emoji: 'video-game' },
    { label: 'Photography', emoji: 'camera-with-flash' },
    { label: 'Traveling', emoji: 'compass' },
    { label: 'Fitness', emoji: 'flexed-biceps' },
    { label: 'Rollerblade', emoji: 'roller-skate' },
    { label: 'Digital Art', emoji: 'artist-palette' },
    { label: '90s', emoji: 'videocassette' },
    { label: 'INFP', emoji: 'milky-way' },
  ],

  /** 语言能力：level 1–5（显示成 5 格），note 显示在下面 */
  languages: [
    { glyph: '中', level: 5, name: { ko: '중국어', en: 'Chinese', zh: '中文' }, note: { ko: '모국어', en: 'Native', zh: '母语' } },
    { glyph: '한', level: 4, name: { ko: '한국어', en: 'Korean', zh: '韩语' }, note: { ko: '매우 능숙', en: 'Highly fluent', zh: '非常熟练' } },
    { glyph: 'A', level: 3, name: { ko: '영어', en: 'English', zh: '英语' }, note: { ko: '중급 · TOEIC 730', en: 'Intermediate · TOEIC 730', zh: '中级 · TOEIC 730' } },
    { glyph: 'あ', level: 1, name: { ko: '일본어', en: 'Japanese', zh: '日语' }, note: { ko: '입문 · 공부 중', en: 'Beginner · learning', zh: '初学 · 学习中' } },
  ] satisfies { glyph: string; level: 1 | 2 | 3 | 4 | 5; name: Localized; note: Localized }[],

  mottos: {
    ko: ['어둠은 나에게 검은 눈을 주었지만, 나는 그것으로 빛을 찾는다.', '비가 내려도, 구름 위의 무지개는 여전히 보인다.'],
    en: ['Darkness gave me black eyes, but I use them to seek light.', 'Even the sky raining though rainbow over the cloud still visible.'],
    zh: ['黑夜给了我一双黑色的眼睛，我却用它寻找光明。', '即使天空下着雨，云层之上的彩虹依然可见。'],
  } satisfies Localized<string[]>,

  studio: {
    name: 'Raindow Studio',
    logo: '/resources/Logo_WithoutGames.png',
    games: [
      {
        id: 'trap-it',
        name: 'Trap It',
        status: 'live',
        platform: 'Android',
        cover: { collection: 'posts/trap-it', key: 'trapit-banner', pixelated: true },
        description: {
          ko: '벽을 돌려 공을 가두는 캐주얼 아케이드 게임. Unity로 혼자 만들었어요.',
          en: 'A casual arcade game: rotate the barrier, trap the ball, chase your high score. Built solo in Unity.',
          zh: '旋转屏障、困住小球的休闲街机游戏。用 Unity 独立开发。',
        },
        playUrl: 'https://play.google.com/store/apps/details?id=com.raindowstudio.trapit',
        postSlug: 'trap-it',
        privacyUrl: '/privacy-policy/TrapIt.html',
        supportUrl: '/support/TrapIt/delete-account.html',
      },
    ] satisfies Game[],
  },

  /**
   * 访问统计（GoatCounter，免费、无 cookie）。
   * 在 https://www.goatcounter.com 注册后，把站点代码（例如 "deian"）填在这里即可开启。
   * 留空 = 关闭。
   */
  analytics: {
    goatcounter: '',
  },
};

export type Site = typeof site;
