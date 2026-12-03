// Pure data about each tool (no React / icons) — shared by the app, the search index and scripts/postbuild.ts.
import type { Localized } from '../lib/types';

export const WIDGET_CATEGORIES = ['focus', 'photo', 'social', 'fun', 'util'] as const;
export type WidgetCategory = (typeof WIDGET_CATEGORIES)[number];

export interface WidgetMeta {
  id: string;
  category: WidgetCategory;
  color: string;
  isNew?: boolean;
  name: Localized;
  desc: Localized;
  keywords: Localized<string[]>;
}

export const WIDGETS: WidgetMeta[] = [
  {
    id: 'focus-timer',
    category: 'focus',
    color: '#ff2bd6',
    name: { ko: '집중 타이머', en: 'Focus Timer', zh: '专注计时' },
    desc: {
      ko: '뽀모도로 타이머 + 빗소리·노이즈 믹서. 백그라운드에서도 정확하고 알림을 보내요.',
      en: 'Pomodoro timer with a rain & noise mixer. Accurate in the background, with notifications.',
      zh: '番茄钟 + 雨声/白噪音混音器。后台也精准计时，到点会提醒。',
    },
    keywords: { ko: ['뽀모도로', '타이머', '집중', '백색소음'], en: ['pomodoro', 'timer', 'focus', 'white noise'], zh: ['番茄钟', '计时器', '专注', '白噪音'] },
  },
  {
    id: 'todo',
    category: 'focus',
    color: '#b6ff3b',
    name: { ko: '할 일', en: 'To-do', zh: '待办' },
    desc: {
      ko: '자동 저장되는 할 일 목록. 드래그로 정렬하고, 하나를 골라 바로 집중 모드로.',
      en: 'An auto-saving to-do list. Drag to reorder, then send one task straight to the focus timer.',
      zh: '自动保存的待办清单。拖动排序，一键把任务交给专注计时。',
    },
    keywords: { ko: ['투두', '체크리스트', '할일'], en: ['todo', 'tasks', 'checklist'], zh: ['待办', '清单', '任务'] },
  },
  {
    id: 'notes',
    category: 'focus',
    color: '#22e6ff',
    name: { ko: '메모장', en: 'Notes', zh: '记事本' },
    desc: {
      ko: '여러 개의 메모, 마크다운 미리보기, .md 내보내기.',
      en: 'Multiple notes with Markdown preview and .md export.',
      zh: '多篇笔记，Markdown 预览，导出 .md。',
    },
    keywords: { ko: ['노트', '마크다운', '메모'], en: ['notes', 'markdown', 'notepad'], zh: ['笔记', 'markdown', '便签'] },
  },
  {
    id: 'golden-hour',
    category: 'photo',
    color: '#ffb020',
    isNew: true,
    name: { ko: '골든아워', en: 'Golden Hour', zh: '黄金时刻' },
    desc: {
      ko: '오늘의 일출·일몰, 골든아워와 블루아워를 타임라인으로. 기본은 서울.',
      en: "Today's sunrise, sunset, golden and blue hour on a timeline. Seoul by default.",
      zh: '今天的日出日落、黄金时刻与蓝调时刻时间轴。默认首尔。',
    },
    keywords: { ko: ['일몰', '일출', '사진', '블루아워'], en: ['sunset', 'sunrise', 'photography', 'blue hour'], zh: ['日落', '日出', '摄影', '蓝调'] },
  },
  {
    id: 'palette',
    category: 'photo',
    color: '#ff5a7a',
    isNew: true,
    name: { ko: '사진 팔레트', en: 'Photo Palette', zh: '照片取色' },
    desc: {
      ko: '사진에서 주요 색을 뽑아 HEX로 복사하고 팔레트 이미지로 저장. 사진은 업로드되지 않아요.',
      en: 'Extract the main colours of a photo, copy HEX codes, save a palette image. Nothing is uploaded.',
      zh: '从照片提取主色，复制 HEX，导出色卡图。照片不会上传。',
    },
    keywords: { ko: ['색상', '컬러', '팔레트', '추출'], en: ['color', 'palette', 'hex', 'extract'], zh: ['颜色', '色卡', '取色'] },
  },
  {
    id: 'exif',
    category: 'photo',
    color: '#22e6ff',
    isNew: true,
    name: { ko: 'EXIF 보기·지우기', en: 'EXIF Viewer & Cleaner', zh: 'EXIF 查看与清除' },
    desc: {
      ko: '사진 속 카메라 정보와 GPS 위치를 확인하고, 올리기 전에 한 번에 지워요.',
      en: 'See the camera data and GPS location hidden in a photo, and strip it before posting.',
      zh: '查看照片里的相机参数和 GPS 位置，发布前一键清除。',
    },
    keywords: { ko: ['exif', '메타데이터', '위치', 'gps'], en: ['exif', 'metadata', 'gps', 'privacy'], zh: ['exif', '元数据', '定位', '隐私'] },
  },
  {
    id: 'caption',
    category: 'social',
    color: '#ff2bd6',
    isNew: true,
    name: { ko: '인스타 캡션', en: 'IG Caption Helper', zh: 'IG 文案助手' },
    desc: {
      ko: '글자 수와 해시태그를 세고, 줄바꿈을 살려서 복사. 자주 쓰는 태그 세트 저장.',
      en: 'Counts characters and hashtags, keeps your line breaks, saves hashtag sets.',
      zh: '统计字数和话题标签，保留换行复制，保存常用标签组。',
    },
    keywords: { ko: ['인스타그램', '해시태그', '캡션', '글자수'], en: ['instagram', 'hashtag', 'caption', 'character count'], zh: ['instagram', '话题', '文案', '字数'] },
  },
  {
    id: 'picker',
    category: 'fun',
    color: '#b6ff3b',
    isNew: true,
    name: { ko: '결정 룰렛', en: 'Decision Wheel', zh: '选择困难转盘' },
    desc: {
      ko: '오늘 뭐 먹지? 룰렛·주사위·제비뽑기. 링크로 친구와 같이 돌려요.',
      en: 'What to eat today? Wheel, dice or draw lots — share the link to spin together.',
      zh: '今天吃什么？转盘、骰子、抽签，分享链接一起转。',
    },
    keywords: { ko: ['룰렛', '주사위', '랜덤', '뽑기'], en: ['wheel', 'dice', 'random', 'picker'], zh: ['转盘', '骰子', '随机', '抽签'] },
  },
  {
    id: 'qr',
    category: 'util',
    color: '#7c6cff',
    isNew: true,
    name: { ko: '네온 QR', en: 'Neon QR', zh: '霓虹二维码' },
    desc: {
      ko: '링크나 텍스트로 네온 컬러 QR 코드를 만들고 PNG·SVG로 저장.',
      en: 'Turn a link or text into a neon QR code and download it as PNG or SVG.',
      zh: '把链接或文字生成霓虹配色二维码，下载 PNG / SVG。',
    },
    keywords: { ko: ['qr', '큐알', '코드'], en: ['qr', 'qr code', 'generator'], zh: ['二维码', 'qr'] },
  },
  {
    id: 'world-clock',
    category: 'util',
    color: '#19e0a0',
    isNew: true,
    name: { ko: '세계 시계', en: 'World Clock', zh: '世界时钟' },
    desc: {
      ko: '서울·베이징 등 도시별 시간을 비교하고, 슬라이더로 회의하기 좋은 시간을 찾아요.',
      en: 'Compare Seoul, Beijing and other cities; slide to find a good meeting time.',
      zh: '对照首尔、北京等城市时间，拖动滑块找适合开会的时间。',
    },
    keywords: { ko: ['시차', '시간대', '시계'], en: ['time zone', 'clock', 'meeting'], zh: ['时差', '时区', '时钟'] },
  },
];

export const widgetById = (id: string) => WIDGETS.find((w) => w.id === id);
