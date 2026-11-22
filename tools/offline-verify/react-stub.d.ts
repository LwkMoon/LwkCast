// Offline stand-ins for react / react-dom types (the real @types/react is not installed in this sandbox).
// Deliberately permissive: they exist only so LwkCast's own code can be strictly typechecked here.
declare module 'react' {
  export type ReactNode = any;
  export type CSSProperties = Record<string, any>;
  export type Dispatch<A> = (a: A) => void;
  export type SetStateAction<S> = S | ((p: S) => S);
  export type RefObject<T> = { current: T | null };
  export type MutableRefObject<T> = { current: T };
  export type KeyboardEvent<T = any> = any; export type ChangeEvent<T = any> = any; export type MouseEvent<T = any> = any;
  export type PropsWithChildren<P = {}> = P & { children?: ReactNode };
  export type ComponentType<P = {}> = (p: P) => any;
  export type FC<P = {}> = (p: P) => any;
  export function useState<S>(i: S | (() => S)): [S, Dispatch<SetStateAction<S>>];
  export function useEffect(f: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useLayoutEffect(f: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useRef<T>(i: T): MutableRefObject<T>;
  export function useRef<T>(i: T | null): RefObject<T>;
  export function useRef<T = undefined>(): MutableRefObject<T | undefined>;
  export function useCallback<T extends (...a: any[]) => any>(f: T, deps: readonly unknown[]): T;
  export function useMemo<T>(f: () => T, deps: readonly unknown[]): T;
  export function useId(): string;
  export function useSyncExternalStore<T>(sub: (cb: () => void) => () => void, get: () => T, getServer?: () => T): T;
  export function createContext<T>(d: T): { Provider: any; Consumer: any; _t?: T };
  export function useContext<T>(c: { _t?: T }): T;
  export const StrictMode: any;
  export const Fragment: any;
  const React: any; export default React;
}
declare module 'react/jsx-runtime' { export const jsx: any, jsxs: any, Fragment: any; }
declare module 'react-dom/client' { export function createRoot(el: Element): { render(n: any): void; unmount(): void }; }
declare namespace JSX { interface IntrinsicAttributes { key?: any } interface IntrinsicElements { [k: string]: any } interface Element {} interface ElementChildrenAttribute { children: {} } }
interface ImportMetaEnv { readonly BASE_URL: string; readonly DEV: boolean; readonly PROD: boolean; readonly MODE: string }
interface ImportMeta { readonly env: ImportMetaEnv }
