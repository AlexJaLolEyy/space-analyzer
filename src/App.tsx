import { AppShell } from "./components/layout/AppShell";
import { ThemeProvider } from "./components/theme/ThemeProvider";
import { ToastProvider } from "./components/ui/ToastProvider";
import { MainWorkspace } from "./MainWorkspace";

function App() {
  return (
    <ThemeProvider>
      <AppShell>
        <MainWorkspace />
      </AppShell>
      <ToastProvider />
    </ThemeProvider>
  );
}

export default App;
