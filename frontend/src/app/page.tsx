import { Leaf } from 'lucide-react';
import DiagnosisForm from './diagnosis-form';
import LanguageSelector from './language-selector';
import LiveSensors from './live-sensors';
import { LanguageProvider } from './language-context';

export default function Home() {
  return (
    <LanguageProvider>
      <div className="flex flex-col min-h-screen">
        <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <div className="container mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary rounded-lg shadow">
                <Leaf className="h-6 w-6 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-xl md:text-2xl font-bold tracking-tight font-headline text-primary">
                  Dr. Krishi
                </h1>
                <p className="text-xs text-muted-foreground -mt-0.5">AI POWERED Agro-Assistant by team KrishiTech</p>
              </div>
            </div>
            <LanguageSelector />
          </div>
        </header>
        <main className="flex-1">
          <LiveSensors />
          <DiagnosisForm />
        </main>
        <footer className="py-6 text-center text-sm text-muted-foreground">
          © {new Date().getFullYear()} Dr. Krishi. A SMART INDIA HACKATHON PROJECT.
        </footer>
      </div>
    </LanguageProvider>
  );
}
