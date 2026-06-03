import "@testing-library/jest-dom/vitest"; //Imports and registers custom DOM matchers for Vitest. This import has no return value 

// Mock localStorage for tests that touch authSlice. here objects just live in memory for the duration of the test.
const localStorageMock = (() => {
  let store: Record<string, string> = {}; //an object whose keys and values are both strings. this is how the localStorage works. starts empty. 
  return {
    getItem: (key: string) => store[key] ?? null, // returns null if the key doesn't exist.
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})(); //define a function and call it instantly so nothing outside can accidentally access or corrupt it directly.

Object.defineProperty(window, "localStorage", { value: localStorageMock });
