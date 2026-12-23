// Large pictures reach the graphics card in strips, one a frame: a whole one takes long enough to show as a stumble.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Texture, Vector2, type WebGLRenderer } from 'three';

const HOW: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, STRIP = 256;
interface Job { to: Texture; strips: ImageBitmap[]; next: number; then: (t: Texture) => void }

export class Pourer {
  private readonly jobs: Job[] = []; private readonly renderer: WebGLRenderer; private readonly at = new Vector2();
  constructor(renderer: WebGLRenderer) { this.renderer = renderer; }
  /** Reads a picture and answers when all of it is on the card. */
  async load(url: string, colourSpace: string, anisotropy: number): Promise<Texture> {
    const reply = await fetch(url); if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
    const whole = await createImageBitmap(await reply.blob(), HOW), { width, height } = whole;
    const strips = await Promise.all(Array.from({ length: Math.ceil(height / STRIP) }, (_, i) => createImageBitmap(whole, 0, i * STRIP, width, Math.min(STRIP, height - i * STRIP), HOW))); whole.close();
    const to = new DataTexture(null, width, height); // room for it, still empty
    to.colorSpace = colourSpace; to.anisotropy = anisotropy; to.magFilter = LinearFilter; to.minFilter = LinearMipmapLinearFilter; to.generateMipmaps = true; to.needsUpdate = true;
    return new Promise((then) => { this.jobs.push({ to, strips, next: 0, then }); });
  }
  /** One strip further. */
  step(): void {
    const j = this.jobs[0]; if (!j) return;
    if (!j.next) this.renderer.initTexture(j.to);
    const strip = j.strips[j.next]!, from = new Texture(strip), last = j.next === j.strips.length - 1;
    j.to.generateMipmaps = last; this.renderer.copyTextureToTexture(from, j.to, null, this.at.set(0, j.next * STRIP)); strip.close(); j.next++;
    if (last) { this.jobs.shift(); j.then(j.to); }
  }
}
