export type Status = 'done' | 'in-progress';
export type FontKey = 'michroma' | 'mono' | 'hanken' | 'big-shoulders';
export interface Picture { src: string; alt: string; caption: string } // src is relative to public/, no leading slash
export interface CodeExcerpt { code: string; lines: [number, number]; caption: string } // code is relative to public/projects/<id>/
export type SectionPicture = Picture | CodeExcerpt;
export type Demo = 'halcyon-frame' | 'ascii-mirror' | 'light-show' | 'layers';
export type HomeEffect = 'chrome-object' | 'ascii-object' | 'pico' | 'layers';
export type PageEffect = 'decrypt-reveal' | 'ascii-sweep' | 'peel' | 'none';
export type Shape = { kind: 'svg'; src: string } | { kind: 'glb'; src: string } | { kind: 'led' } | { kind: 'layers'; manifest: string };
export interface Project {
  id: string; title: string; shortTitle?: string; hook: string; date: string; status: Status; badge?: string;
  tags: string[]; font: FontKey; colour: { accent: string; tint: string };
  headline: string; summary: string; idea: string; inside: string;
  credit: { me: string; claude: string }; timeline: string[];
  pictures: { idea?: SectionPicture; credit?: SectionPicture; inside?: SectionPicture; timeline?: Picture };
  demo: Demo; homeEffect: HomeEffect; homeSrc?: string; // homeSrc is relative to public/, no leading slash; required for chrome-object and ascii-object
  pageEffect: PageEffect; shape: Shape;
  links?: { label: string; href: string }[];
}
export const isCode = (p: SectionPicture): p is CodeExcerpt => 'code' in p;
