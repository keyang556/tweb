// @vitest-environment ./src/tests/domEnv.ts
import {afterEach, beforeAll, describe, expect, test, vi} from 'vitest';
import {fileInMessage, loadWrapDocument} from '@/tests/helpers/wrapDocumentFixture';
import deferredPromise from '@helpers/cancellablePromise';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import pause from '@helpers/schedulers/pause';
import {registerHotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import getDownloadMediaDetails from '@appManagers/utils/download/getDownloadMediaDetails';
import Modes from '@config/modes';
import I18n from '@lib/langPack';

vi.mock('@components/wrappers/photo', () => ({default: async() => ({images: {}})}));
vi.mock('@lib/apiManagerProxy', () => import('@/tests/mocks/stubModule'));

let wrapDocument: typeof import('@components/wrappers/document').default;
let rootScope: typeof import('@lib/rootScope').default;
const downloadMedia = vi.fn((_options: any) => deferredPromise<Blob>());
const cancelDownload = vi.fn();

beforeAll(async() => {
  wrapDocument = await loadWrapDocument();
  rootScope = (await import('@lib/rootScope')).default;
  const appDownloadManager = (await import('@lib/appDownloadManager')).default;
  appDownloadManager.construct({
    apiFileManager: {downloadMedia, cancelDownload},
    appPollsManager: {getRandomIdByUploadingFileName: async() => undefined}
  } as any);
  registerHotReloadGuard({appImManager: {} as any});
});

async function renderRow(id: string, options: {downloading?: 'saved' | 'read', autoDownloadSize?: number, thumb?: boolean} = {}) {
  const thumbs = options.thumb ? [{_: 'photoSize', type: 'm', w: 90, h: 90, size: 1000}] : undefined;
  const doc = {_: 'document', id, file_name: 'archive.zip', mime_type: 'application/zip', size: 30 * 1024 * 1024, thumbs};
  const {fileName: onItsWay} = getDownloadMediaDetails({media: doc as any, downloadId: options.downloading === 'saved' ? '1' : undefined});
  const element = await wrapDocument(fileInMessage(doc, {
    cacheContext: {downloaded: 0, url: '', type: 'full'} as any,
    autoDownloadSize: options.autoDownloadSize,
    managers: {apiFileManager: {isDownloading: async(fileNames: string[]) => !!options.downloading && fileNames.includes(onItsWay)}} as any
  }));
  document.body.append(element);
  return element;
}

describe('a file row during a download', () => {
  afterEach(() => {
    document.body.replaceChildren();
    downloadMedia.mockClear();
    cancelDownload.mockClear();
  });

  test.each([
    {id: '14', start: 'manual', autoDownloadSize: 0, thumb: false},
    {id: '15', start: 'automatic', autoDownloadSize: Infinity, thumb: true},
    {id: '16', start: 'another tab', downloading: 'read' as const, thumb: true}
  ])('only the icon or thumbnail cancels a download ($start)', async(options) => {
    const row = await renderRow(options.id, options);
    const name = row.querySelector<HTMLElement>('.document-name')!;
    if(options.start === 'manual') simulateClickEvent(name);
    expect(row.classList.contains('downloading')).toBe(true);

    simulateClickEvent(name);
    simulateClickEvent(row);
    await pause(0);
    expect(cancelDownload).not.toHaveBeenCalled();
    expect(downloadMedia).toHaveBeenCalledOnce();

    simulateClickEvent(row.querySelector<HTMLElement>(options.thumb ? '.document-download' : '.document-ico')!);
    await pause(0);
    expect(cancelDownload).toHaveBeenCalledOnce();
  });

  test('joins the download it hears of and starts none', async() => {
    await renderRow('11');
    expect(downloadMedia).not.toHaveBeenCalled();

    rootScope.dispatchEventSingle('document_downloading', '11');
    expect(downloadMedia).toHaveBeenCalledOnce();
    expect(downloadMedia.mock.calls[0][0]).toMatchObject({onlyAttach: true});
  });

  test.each(['saved' as const, 'read' as const])('drawn while the file is being %s, joins that download and starts none', async(downloading) => {
    const element = await renderRow('12' + downloading, {downloading});
    expect(downloadMedia).toHaveBeenCalledOnce();
    expect(downloadMedia.mock.calls[0][0]).toMatchObject({onlyAttach: true});
    expect(element.classList.contains('downloading')).toBe(true);
  });

  test('still downloads the file by itself when the automatic download of files takes it', async() => {
    await renderRow('13', {autoDownloadSize: Infinity});
    expect(downloadMedia).toHaveBeenCalledOnce();
    expect(downloadMedia.mock.calls[0][0].onlyAttach).toBeUndefined();
  });
});


describe('accessible download progress on an actual file row', () => {
  afterEach(() => {
    document.body.replaceChildren();
    downloadMedia.mockClear();
    Modes.a11y = false;
  });

  test.each(['completed', 'failed'] as const)('clears the focused progress status when a mirrored download is %s', async(outcome) => {
    Modes.a11y = true;
    const row = await renderRow('progress-' + outcome, {downloading: 'read'});
    const icon = row.querySelector<HTMLElement>('.document-ico')!;
    icon.focus();
    const options = downloadMedia.mock.calls[downloadMedia.mock.calls.length - 1][0];
    const {fileName} = getDownloadMediaDetails(options);
    const total = options.media.size;
    rootScope.dispatchEventSingle('download_progress', {fileName, done: total * 0.9, total, offset: 0});
    expect(row.querySelector('[role="status"]')?.textContent).toBe(I18n.format('AccDescr.FileDownloadingProgress', true));
    // Completion/failure should clear progress even when focus has moved to another message.
    icon.blur();
    const download = downloadMedia.mock.results[downloadMedia.mock.results.length - 1].value;
    if(outcome === 'completed') download.resolve(new Blob());
    else download.reject({type: 'DOWNLOAD_FAILED'});
    await vi.waitFor(() => {
      expect(row.querySelector('[role="status"]')).toBeNull();
      expect(row.classList.contains('downloading')).toBe(false);
      expect(row.dataset.a11yFileState).toBe(I18n.format(outcome === 'completed' ? 'AccDescr.FileTransferCompleted' : 'AccDescr.FileNotCached', true));
      expect(icon.getAttribute('aria-label')).not.toContain(I18n.format('AccDescr.FileDownloadingProgress', true));
    }, {timeout: 3000});
  });
});
