import { AppShell } from "./components/layout/AppShell";
import { ThemeProvider } from "./components/theme/ThemeProvider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MainWorkspace } from "./MainWorkspace";

function App() {
  return (
    <ThemeProvider>
      <TooltipProvider>
        <AppShell>
          <MainWorkspace />
        </AppShell>
      </TooltipProvider>
      <Toaster position="bottom-right" />
    </ThemeProvider>
  );
}

export default App;
