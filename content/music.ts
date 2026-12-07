// ─────────────────────────────────────────────────────────────
//  背景音乐播放器的曲目（所有页面右下角的播放器）
//  - 音频文件放在 public/audio/ 里，推荐 MP3（所有浏览器都能播）
//  - 想换歌：把新文件放进 public/audio/，在下面加一行或改掉 src 即可；顺序就是播放顺序
//  - 进入网站时会自动播放：第一次来放第一首，之后从上次听的那首开始（访客上次按了暂停就不自动播放）
//  - 列表为空时播放器不显示
//  - 封面放在 public/audio/covers/ 里（正方形，360px 左右就够）
//  现在的曲目：两首用剪映（CapCut）AI 音乐生成；三首用 Suno（订阅后下载的原文件，没有重新编码）。
//  封面：Americano、Sunset on the Café Window、Rainy Day 三张是用 ChatGPT（Codex）生成的照片风格图；
//  Another Rainy Day、Sun After Rain 两张取自 Suno 文件自带的图。
// ─────────────────────────────────────────────────────────────
import type { Localized } from '../src/lib/types';

export interface Track {
  /** 曲名：一个名字，或者三种语言各一个 */
  title: string | Localized;
  /** 站内路径，例如 /audio/rainy.mp3 */
  src: string;
  /** 作者或来源，显示在标题下面 */
  by?: string;
  /** 封面图（正方形），例如 /audio/covers/rainy.webp；不写就显示一张唱片 */
  cover?: string;
}

export const tracks: Track[] = [
  { title: 'Americano', src: '/audio/cafe-study.mp3', by: 'DeiAn · CapCut AI', cover: '/audio/covers/cafe-study.webp' },
  { title: 'Sunset on the Café Window', src: '/audio/cafe-light.mp3', by: 'DeiAn · CapCut AI', cover: '/audio/covers/cafe-light.webp' },
  { title: 'Rainy Day', src: '/audio/rainy.mp3', by: 'DeiAn · Suno', cover: '/audio/covers/rainy.webp' },
  { title: 'Another Rainy Day', src: '/audio/another-rainy-day.mp3', by: 'DeiAn · Suno', cover: '/audio/covers/another-rainy-day.webp' },
  { title: 'Sun After Rain', src: '/audio/sun-after-rain.mp3', by: 'DeiAn · Suno', cover: '/audio/covers/sun-after-rain.webp' },
];
