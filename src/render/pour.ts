// Large pictures reach the graphics card in strips, one a frame: a whole one takes long enough to show as a stumble.
import { whole as patiently } from '../patient.ts';
import { Box2, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, Texture, Vector2, type WebGLRenderer } from 'three';
import type { Packer } from './compress.ts';

const HOW: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, STRIP = 256;
interface Job { to: Texture; from: Texture; whole: ImageBitmap; row: number; then: (t: Texture) => void }

export class Pourer {
  private readonly jobs: Job[] = []; private readonly renderer: WebGLRenderer; private readonly at = new Vector2(); private readonly part = new Box2();
  private readonly packer: Packer;
  constructor(renderer: WebGLRenderer, packer: Packer) { this.renderer = renderer; this.packer = packer; }
  private open = 0;
  /** Pictures are still on their way. */
  get busy(): boolean { return this.open > 0; }
  /** Reads a picture and answers when all of it is on the card. */
  async load(url: string, colourSpace: string, anisotropy: number): Promise<Texture> { this.open++; try { return await this.read(url, colourSpace, anisotropy); } finally { this.open--; } }
  private async read(url: string, colourSpace: string, anisotropy: number): Promise<Texture> {
    const reply = await patiently(url); if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
    const whole = await createImageBitmap(await reply.blob(), HOW), { width, height } = whole;
    const to = new DataTexture(null, width, height); to.source.dataReady = false; // room for it, still empty
    to.colorSpace = colourSpace; to.anisotropy = anisotropy; to.magFilter = LinearFilter; to.minFilter = LinearMipmapLinearFilter; to.generateMipmaps = true; to.needsUpdate = true;
    if (url.endsWith('/detail.webp')) to.wrapS = to.wrapT = RepeatWrapping;
    to.userData.size = { width, height }; return new Promise((then) => { this.jobs.push({ to, from: new Texture(whole), whole, row: 0, then }); });
  }
  /** One strip further, and a frame of its own to pack the whole. */
  step(): void {
    const j = this.jobs[0]; if (!j) return;
    if (j.row === j.to.userData.size.height) { this.jobs.shift(); if (j.to.colorSpace === SRGBColorSpace) this.packer.pack(j.to); j.then(j.to); return; }
    if (!j.row) this.renderer.initTexture(j.to);
    // the rows are picked while copying: Firefox takes the wrong part of a picture that was cut up beforehand
    const { width, height } = j.to.userData.size as { width: number; height: number }, end = Math.min(height, j.row + STRIP), last = end === height;
    j.to.generateMipmaps = last; this.renderer.copyTextureToTexture(j.from, j.to, this.part.set(this.at.set(0, j.row).clone(), new Vector2(width, end)), this.at); j.row = end;
    if (last) j.whole.close();
  }
}
