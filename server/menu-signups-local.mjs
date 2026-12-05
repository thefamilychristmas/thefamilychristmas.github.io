import {readFile, writeFile, mkdir, rename} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createMenuSignupApi} from './menu-signups-core.mjs';

export function createFileSignupStore(filename) {
  let queue = Promise.resolve();
  const read = async () => {
    try { return JSON.parse(await readFile(filename, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
  };
  const change = operation => {
    const result = queue.then(async () => {
      const claims = await read();
      if (!operation(claims)) return false;
      await mkdir(path.dirname(filename), {recursive: true});
      const temporary = `${filename}.${randomUUID()}.tmp`;
      await writeFile(temporary, JSON.stringify(claims, null, 2), {mode: 0o600});
      await rename(temporary, filename);
      return true;
    });
    queue = result.catch(() => {});
    return result;
  };
  return {
    list: async () => { await queue; return read(); },
    claim: (dishId, person, receiptHash) => change(claims => {
      if (claims[dishId]) return false;
      claims[dishId] = {person, receiptHash}; return true;
    }),
    cancel: (dishId, receiptHash) => change(claims => {
      if (claims[dishId]?.receiptHash !== receiptHash) return false;
      delete claims[dishId]; return true;
    })
  };
}

export function createLocalSignupHandler(root, options = {}) {
  const configuredCode = options.familyCode ?? process.env.FAMILY_MENU_CODE;
  const codeFromFile = readFile(path.join(root, '.local', 'signup-settings.json'), 'utf8')
    .then(contents => JSON.parse(contents).familyCode)
    .catch(error => { if (error.code === 'ENOENT') return ''; throw error; });
  const store = createFileSignupStore(options.stateFile || path.join(root, '.local', 'menu-signups.json'));
  return async (req, res) => {
    const origin = `http://${req.headers.host}`;
    const api = createMenuSignupApi({familyCode: configuredCode ?? await codeFromFile, store, allowedOrigin: origin,
      getSite: async () => JSON.parse(await readFile(path.join(root, 'data', 'site.json'), 'utf8'))});
    const request = new Request(new URL(req.url, origin), {method: req.method, headers: req.headers,
      ...(!['GET', 'HEAD'].includes(req.method) ? {body: req, duplex: 'half'} : {})});
    const response = await api(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  };
}
