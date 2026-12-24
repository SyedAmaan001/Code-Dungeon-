/**
 * Starts Unity's own `world.loader.js` build (browser only). The script tag is created by
 * our nonce-trusted code, so the page's 'strict-dynamic' policy admits it, and the framework
 * script the loader adds in the same way.
 */
import { WORLD_BUILD } from "./config";

export interface UnityInstance {
  SendMessage(object: string, method: string, value: string): void;
  Quit(): Promise<void>;
}

type CreateUnityInstance = (
  canvas: HTMLCanvasElement,
  config: Record<string, unknown>,
  onProgress?: (progress: number) => void,
) => Promise<UnityInstance>;

declare global {
  interface Window {
    createUnityInstance?: CreateUnityInstance;
  }
}

/** Unity's error text for a failure in the build itself, rather than elsewhere on the page. */
const FROM_WORLD = /\/unity\/world\/|wasm|out of memory/i;

let loader: Promise<CreateUnityInstance> | undefined;

/** One script tag however often the page mounts; a failed download can be tried again. */
function loadUnityLoader(): Promise<CreateUnityInstance> {
  loader ??= new Promise<CreateUnityInstance>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${WORLD_BUILD}.loader.js`;
    script.onload = () =>
      window.createUnityInstance
        ? resolve(window.createUnityInstance)
        : reject(new Error("the loader did not define createUnityInstance"));
    script.onerror = () => {
      script.remove();
      reject(new Error("the loader could not be downloaded"));
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    loader = undefined;
    throw error;
  });
  return loader;
}

/** Starts the world on `canvas`. `onError` reports failures that Unity doesn't reject with. */
export async function createWorldInstance(
  canvas: HTMLCanvasElement,
  onProgress: (progress: number) => void,
  onError: (message: string) => void,
): Promise<UnityInstance> {
  const create = await loadUnityLoader();
  // The player may have left while the loader was downloading.
  if (!canvas.isConnected) throw new Error("the page was closed");
  const instance = await create(
    canvas,
    {
      dataUrl: `${WORLD_BUILD}.data.br`,
      frameworkUrl: `${WORLD_BUILD}.framework.js.br`,
      codeUrl: `${WORLD_BUILD}.wasm.br`,
      streamingAssetsUrl: "/unity/world/StreamingAssets",
      companyName: "Code Dungeon",
      productName: "Code Dungeon World",
      productVersion: "0",
      // Some download failures only reach this banner, and the promise then never settles.
      showBanner: (message: string, type?: string) => {
        if (type === "error") onError(message);
        else console.warn("[code-dungeon] world:", message);
      },
      // Returning true replaces Unity's alert(). Unity listens to every error on the page, so
      // only errors from the build itself end the world.
      errorHandler: (message: string, filename?: string) => {
        if (FROM_WORLD.test(`${filename ?? ""} ${message}`)) onError(message);
        return true;
      },
    },
    onProgress,
  );
  return {
    SendMessage: (object, method, value) => instance.SendMessage(object, method, value),
    Quit: () => quit(instance, canvas),
  };
}

/**
 * Unity shuts down on its next frame and still uses the canvas then. React may already have
 * removed it, so keep a detached canvas in the document, unseen, until Unity is done.
 */
async function quit(instance: UnityInstance, canvas: HTMLCanvasElement) {
  const detached = !canvas.isConnected;
  if (detached) {
    canvas.style.display = "none";
    document.body.append(canvas);
  }
  // A crashed build never answers.
  const giveUp = new Promise<void>((resolve) => setTimeout(resolve, 5_000));
  await Promise.race([instance.Quit(), giveUp]).catch(() => {});
  if (detached) canvas.remove();
}
