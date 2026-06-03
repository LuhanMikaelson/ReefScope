import { StrictMode } from "react"; //double-invokes renders and effects to help you catch bugs and side effects early
import { createRoot } from "react-dom/client"; 
import { Provider } from "react-redux"; //makes Redux available to all components, no need to manually passing it as props.
import { store } from "./store"; //the single source of truth that holds the entire app's global state. helps to manage state in a predictable way and makes it easier to debug and test the application.
import { initializeAuth } from "./store/slices/authSlice"; //Its job is to check whether a user is already logged in when the app loads. It looks for a token in localStorage.
import ThemeProvider from "./components/layout/ThemeProvider"; //Imports a custom ThemeProvider component. styling
import App from "./App";

// Check for existing session on app load
store.dispatch(initializeAuth()); //renders before anything, looks for the auth token in localStorage and updates it if expired.

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Provider store={store}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </Provider>
  </StrictMode>
);
// the "root" is from index.html file