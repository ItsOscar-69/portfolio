const RESERVED_IDS = ['top', 'opening', 'about', 'main', 'chapter-menu', 'projects'];
const FONTS = ['michroma', 'mono', 'hanken', 'big-shoulders'];
const DEMOS = ['halcyon-frame', 'ascii-mirror', 'light-show', 'layers'];
const HOME_EFFECTS = ['chrome-object', 'ascii-object', 'pico', 'layers'];
const PAGE_EFFECTS = ['decrypt-reveal', 'ascii-sweep', 'peel', 'none'];
const SECTIONS = ['idea', 'credit', 'inside', 'timeline'];
const HEX = /^#[0-9a-f]{6}$/i;

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export interface ValidateIo {
  fileExists: (publicPath: string) => boolean;
  lineCount: (publicPath: string) => number;
}

// Returns a list of problems (empty when the list is valid). Never throws.
export function validateProjects(projects: unknown, io: ValidateIo): string[] {
  if (!Array.isArray(projects) || projects.length === 0) return ['the project list must contain at least one project'];
  const errors: string[] = [];
  const seen = new Set<string>();

  projects.forEach((p: unknown, i: number) => {
    const id = isObject(p) && isText(p.id) ? p.id : '';
    const where = `project ${i + 1}${id ? ` (${id})` : ''}`;
    const fail = (msg: string) => errors.push(`${where}: ${msg}`);
    if (!isObject(p)) { fail('must be an object'); return; }

    for (const key of ['id', 'title', 'hook', 'date', 'status', 'headline', 'summary', 'idea', 'inside']) {
      if (!isText(p[key])) fail(`"${key}" is required and must be text`);
    }
    if (id) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) fail('"id" must be kebab-case, like "my-project"');
      if (RESERVED_IDS.includes(id)) fail(`"id" "${id}" is reserved by the page`);
      if (seen.has(id)) fail('"id" is already used by another project');
      seen.add(id);
    }
    if (p.shortTitle !== undefined && !isText(p.shortTitle)) fail('"shortTitle" must be text when given');
    if (p.badge !== undefined && !isText(p.badge)) fail('"badge" must be text when given');
    if (isText(p.date) && !/^\d{4}-(0[1-9]|1[0-2])$/.test(p.date)) fail('"date" must look like YYYY-MM');
    if (isText(p.status) && !['done', 'in-progress'].includes(p.status)) fail('"status" must be "done" or "in-progress"');
    if (!Array.isArray(p.tags) || p.tags.length < 1 || p.tags.length > 5 || !p.tags.every(isText)) fail('"tags" must be a list of 1 to 5 labels');
    if (!isText(p.font) || !FONTS.includes(p.font)) fail(`"font" must be one of: ${FONTS.join(', ')}`);
    if (!isText(p.demo) || !DEMOS.includes(p.demo)) fail(`"demo" must be one of: ${DEMOS.join(', ')}`);
    if (!isText(p.homeEffect) || !HOME_EFFECTS.includes(p.homeEffect)) fail(`"homeEffect" must be one of: ${HOME_EFFECTS.join(', ')}`);
    if (!isText(p.pageEffect) || !PAGE_EFFECTS.includes(p.pageEffect)) fail(`"pageEffect" must be one of: ${PAGE_EFFECTS.join(', ')}`);

    if (p.homeEffect === 'chrome-object' || p.homeEffect === 'ascii-object' || p.homeSrc !== undefined) {
      if (!isText(p.homeSrc)) fail('"homeSrc" is required for chrome-object and ascii-object, and must be a path');
      else if (p.homeSrc.startsWith('/')) fail('"homeSrc" must not start with a slash');
      else if (!io.fileExists(p.homeSrc)) fail(`"homeSrc" file not found: public/${p.homeSrc}`);
    }

    const colour = p.colour;
    for (const key of ['accent', 'tint']) {
      const value = isObject(colour) ? colour[key] : undefined;
      if (typeof value !== 'string' || !HEX.test(value)) fail(`"colour.${key}" must be a colour like "#6fd6d2"`);
    }

    const credit = p.credit;
    for (const key of ['me', 'claude']) {
      if (!isObject(credit) || !isText(credit[key])) fail(`"credit.${key}" is required and must be text`);
    }

    if (!Array.isArray(p.timeline) || p.timeline.length < 4 || p.timeline.length > 7 || !p.timeline.every(isText)) {
      fail('"timeline" must be a list of 4 to 7 steps');
    }

    const pictures = p.pictures;
    if (!isObject(pictures)) fail('"pictures" must be an object');
    else {
      for (const key of Object.keys(pictures)) if (!SECTIONS.includes(key)) fail(`"pictures.${key}" is not a section (use ${SECTIONS.join(', ')})`);
      for (const key of SECTIONS) {
        const pic = pictures[key];
        if (pic === undefined) continue;
        const at = `pictures.${key}`;
        if (!isObject(pic)) { fail(`"${at}" must be an object`); continue; }
        if (!isText(pic.caption)) fail(`"${at}.caption" is required and must be text`);
        if ('code' in pic) {
          if (key === 'timeline') fail(`"${at}" must be an image, not a code excerpt`);
          if (!isText(pic.code)) { fail(`"${at}.code" must be a file name`); continue; }
          if (!/^[A-Za-z0-9_.-]+$/.test(pic.code) || pic.code.includes('..')) { fail(`"${at}.code" must be a plain file name`); continue; }
          const file = `projects/${id}/${pic.code}`;
          if (!io.fileExists(file)) { fail(`"${at}" file not found: public/${file}`); continue; }
          const lines = pic.lines;
          if (!Array.isArray(lines) || lines.length !== 2 || !lines.every(Number.isInteger) || lines[0] < 1 || lines[0] > lines[1]) {
            fail(`"${at}.lines" must be [first, last] line numbers`);
          } else {
            const total = io.lineCount(file);
            if (lines[1] > total) fail(`"${at}.lines" goes past the end of ${pic.code} (${total} lines)`);
          }
        } else {
          if (!isText(pic.alt)) fail(`"${at}.alt" is required and must be text`);
          if (!isText(pic.src)) fail(`"${at}.src" is required and must be a path`);
          else if (pic.src.startsWith('/')) fail(`"${at}.src" must not start with a slash`);
          else if (!io.fileExists(pic.src)) fail(`"${at}.src" file not found: public/${pic.src}`);
        }
      }
    }

    const shape = p.shape;
    const needFile = (value: unknown, field: string) => {
      if (!isText(value)) fail(`"${field}" is required and must be a path`);
      else if (!io.fileExists(value)) fail(`"${field}" file not found: public/${value}`);
    };
    if (!isObject(shape)) fail('"shape" must be an object');
    else if (shape.kind === 'svg' || shape.kind === 'glb') needFile(shape.src, 'shape.src');
    else if (shape.kind === 'layers') needFile(shape.manifest, 'shape.manifest');
    else if (shape.kind !== 'led') fail('"shape.kind" must be svg, glb, led or layers');

    if (p.links !== undefined && (!Array.isArray(p.links) || !p.links.every((l) => isObject(l) && isText(l.label) && isText(l.href)))) {
      fail('"links" must be a list of { label, href }');
    }
  });
  return errors;
}
