// Logotipo de la app: el de la barra y el que proponen los móviles. Cada toque se guarda y llega a todo el mundo.
import { appIcons, iconPaths, imagePaths, resolveIcon } from '../app-icons.js';
import { h, icon, tr, skeleton, failure, action } from './kit.js';

const places = {
  web: ['Barra de navegación', 'El logotipo de arriba de la web y el de la pestaña del navegador.'],
  mobile: ['Icono automático del móvil', 'El que se guarda al añadir la web a la pantalla de inicio y el de las apps que lo tienen en automático.']
};

// El navegador reduce la imagen antes de subirla; el servidor la vuelve a comprobar.
async function readImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'].includes(file.type) || file.size > 12_000_000) throw Error(tr('Elige una imagen JPG, PNG o WebP de hasta 12 MB.'));
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode().catch(() => { throw Error(tr('La imagen no es válida. Prueba con otra foto.')); });
    const canvas = h('canvas', { width: 512, height: 512 }), width = image.naturalWidth || 512, height = image.naturalHeight || 512, scale = 512 / Math.max(width, height);
    canvas.getContext('2d').drawImage(image, (512 - width * scale) / 2, (512 - height * scale) / 2, width * scale, height * scale);
    return canvas.toDataURL('image/png').split(',')[1];
  } finally { URL.revokeObjectURL(source); }
}

export function brandCard({ api, client, toast, confirm, applyConfig }) {
  let brand = null;
  const body = h('div.adm-stack', skeleton(2));
  const upload = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/svg+xml', hidden: true });
  const node = h('section.adm-card', h('div.adm-card-head', h('h3', tr('Logotipo de la app')), upload,
    action(tr('Subir imagen'), () => upload.click(), { glyph: 'image' })), body);

  async function update(method, route, data, message) {
    try {
      brand = await api('/brand' + route, method, data);
      applyConfig({ brand });
      paint();
      toast(message);
    } catch (error) {
      toast(error.message, 'error');
      paint();
    }
  }
  upload.addEventListener('change', async () => {
    const [file] = upload.files;
    upload.value = '';
    if (!file) return;
    try {
      const image = await readImage(file);
      await update('POST', '/image', { image }, tr('Imagen subida. Elige dónde usarla.'));
    } catch (error) { toast(error.message, 'error'); }
  });

  function paint() {
    const small = id => id === 'custom' ? imagePaths(brand.image, client.endpoint).small : iconPaths(id).small;
    const seasonal = resolveIcon(null, { seasons: client.get('appConfig')?.seasons }).id;
    const options = [['auto', tr('Según la temporada'), seasonal], ...(brand.image ? [['custom', tr('Tu imagen'), 'custom']] : []), ...Object.entries(appIcons).map(([id, { label }]) => [id, tr(label), id])];
    body.replaceChildren(...Object.entries(places).map(([place, [name, detail]]) => h('div.adm-field', h('span.adm-label', tr(name)), h('small.adm-hint', tr(detail)),
      h('div.adm-logos', { role: 'radiogroup', 'aria-label': tr(name) }, options.map(([id, label, image]) => h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(brand[place] === id), onclick: () => brand[place] !== id && void update('PUT', '', { ...brand, [place]: id }, tr('Logotipo actualizado para todo el mundo.'))
      }, h('img', { src: small(image), alt: '', width: 56, height: 56 }), id === 'auto' && h('i', icon('calendar')), h('span', label)))))),
    h('p.adm-hint', tr('Quien ha elegido su propio icono en Ajustes lo conserva. Las apps instaladas solo pueden poner los diseños que llevan dentro: con una imagen propia siguen con el de la temporada.')),
    ...(brand.image ? [h('div.adm-actions', action(tr('Quitar tu imagen'), async () => {
      if (!await confirm({ title: tr('¿Quitar tu imagen?'), message: tr('Donde se use, el logotipo vuelve a ser el de la temporada.'), accept: tr('Quitar'), danger: true })) return;
      await update('DELETE', '/image', undefined, tr('Imagen quitada.'));
    }, { kind: 'is-danger', glyph: 'trash' }))] : []));
  }
  return {
    node,
    async load() {
      try {
        const next = await api('/brand');
        if (JSON.stringify(next) === JSON.stringify(brand)) return;
        brand = next;
        paint();
      } catch (error) {
        if (!brand) body.replaceChildren(failure(error, () => this.load()));
      }
    }
  };
}
