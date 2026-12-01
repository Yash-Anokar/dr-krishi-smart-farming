'use client';

import { useState, useCallback, useEffect, useRef, useContext, useActionState } from 'react';
import Image from 'next/image';
import { UploadCloud, X, Leaf, Microscope, Syringe, Loader2, AlertCircle, Droplets, FlaskConical, ScanSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { runDiagnosis, type FormState, type DiagnosisResult } from './actions';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { LanguageContext } from './language-context';
import { translations } from '@/locales/translations';
import { SprinklerControl } from './sprinkler-control';
import { FertilizerControl } from './fertilizer-control';
import { Progress } from '@/components/ui/progress';

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
  });

function LoadingOverlay({ text }: { text: string }) {
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        const timer = setInterval(() => {
            setProgress((prev) => {
                if (prev >= 95) {
                    clearInterval(timer);
                    return 95;
                }
                return prev + 5;
            });
        }, 400);

        return () => {
            clearInterval(timer);
        };
    }, []);

    return (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-4 w-full max-w-md p-8 rounded-lg">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
                <p className="text-lg font-medium text-foreground">{text}</p>
                <p className="text-sm text-muted-foreground">Please wait while the diagnosis is in progress...</p>
                <Progress value={progress} className="w-full mt-4" />
            </div>
        </div>
    );
}

export default function DiagnosisForm() {
  const { language } = useContext(LanguageContext);
  const t = translations[language];

  const initialState: FormState = { status: 'idle', message: '', data: null };
  const [state, formAction, isPending] = useActionState(runDiagnosis, initialState);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [base64, setBase64] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [result, setResult] = useState<DiagnosisResult | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (isPending) return;

    if (state.status === 'success' && state.data) {
      setResult(state.data);
    } else if (state.status === 'error') {
      toast({
        variant: 'destructive',
        title: t.diagnosisFailed,
        description: state.message,
      });
      // Reset result on error to hide previous successful results
      setResult(null);
    }
  }, [state, toast, t, isPending]);

  const handleFileChange = useCallback(async (selectedFile: File | null) => {
    if (!selectedFile) return;

    if (selectedFile.size > 4 * 1024 * 1024) { // 4MB limit
      toast({
        variant: 'destructive',
        title: t.fileTooLarge,
        description: t.fileTooLargeDescription,
      });
      return;
    }
    
    setFile(selectedFile);
    setPreview(URL.createObjectURL(selectedFile));
    const base64String = await fileToBase64(selectedFile);
    setBase64(base64String);
    setResult(null); // Clear previous results when a new file is chosen
  }, [toast, t]);
  
  const onDrop = useCallback((acceptedFiles: File[]) => {
    setIsDragging(false);
    if (acceptedFiles.length > 0) {
      handleFileChange(acceptedFiles[0]);
    }
  }, [handleFileChange]);

  const removeFile = useCallback(() => {
    setFile(null);
    setPreview(null);
    setBase64('');
    setResult(null);
    if (formRef.current) {
        // This is a temp fix for a NextJS bug.
        const newForm = document.createElement('form');
        formRef.current.parentNode?.insertBefore(newForm, formRef.current);
        formRef.current.remove();
        (newForm as any).name = formRef.current.name;
        (newForm as any).action = formRef.current.action;
        (formRef as any).current = newForm;
    }
  }, []);

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8 md:py-12">
       {isPending && <LoadingOverlay text={t.diagnosing} />}

      <form action={formAction} ref={formRef} className="space-y-8">
        <input type="hidden" name="photoDataUri" value={base64} />
        <input type="hidden" name="language" value={language} />

        {!file && (
           <Card
            onDragEnter={() => setIsDragging(true)}
            onDragLeave={() => setIsDragging(false)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              onDrop(Array.from(e.dataTransfer.files));
            }}
            className={cn("transition-all", isDragging && "border-primary ring-2 ring-primary")}
          >
             <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Leaf className="text-primary"/>
                    {t.uploadPlantImage}
                </CardTitle>
                <CardDescription>{t.uploadPlantImageDescription}</CardDescription>
            </CardHeader>
            <CardContent>
                <label htmlFor="file-upload" className="flex flex-col items-center justify-center w-full h-64 border-2 border-dashed rounded-lg cursor-pointer bg-secondary/50 hover:bg-secondary/80 transition-colors">
                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        <UploadCloud className="w-10 h-10 mb-3 text-muted-foreground" />
                        <p className="mb-2 text-sm text-muted-foreground"><span className="font-semibold text-primary">{t.clickToUpload}</span> {t.orDragAndDrop}</p>
                        <p className="text-xs text-muted-foreground">{t.imageFormatSuggestion}</p>
                    </div>
                    <input id="file-upload" type="file" className="hidden" accept="image/png, image/jpeg, image/webp" onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)} />
                </label>
            </CardContent>
           </Card>
        )}

        {preview && (
          <Card>
            <CardHeader>
                <CardTitle>{t.imagePreview}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative w-full max-w-md mx-auto aspect-square overflow-hidden rounded-lg border shadow-sm">
                <Image src={preview} alt="Plant preview" fill objectFit="cover" />
                <Button variant="destructive" size="icon" className="absolute top-2 right-2 rounded-full h-8 w-8" onClick={removeFile}>
                  <X className="h-4 w-4" />
                  <span className="sr-only">{t.removeImage}</span>
                </Button>
              </div>
              <div className="flex justify-center pt-4">
                <Button type="submit" disabled={isPending} className="w-full sm:w-auto">
                  {isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t.diagnosing}
                    </>
                  ) : (
                    <>
                      <Microscope className="mr-2 h-4 w-4" />
                      {t.diagnosePlant}
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </form>

      <div className="mt-8 space-y-8">
        {state.status === 'error' && !isPending && (
           <Alert variant="destructive">
             <AlertCircle className="h-4 w-4" />
             <AlertTitle>Error</AlertTitle>
             <AlertDescription>{state.message}</AlertDescription>
           </Alert>
        )}

        {result && !isPending && (
            <div className="space-y-8 animate-in fade-in-0 duration-500">
                {result.warnings.length > 0 && (
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>{t.aiPartial}</AlertTitle>
                    <AlertDescription>
                      <ul className="list-disc pl-4">
                        {result.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </AlertDescription>
                  </Alert>
                )}

                {result.ml && (
                  <Card className="border-green-600/40 bg-green-600/5">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-3 font-headline text-green-700">
                        <ScanSearch className="h-6 w-6" />
                        {t.cnnResult}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-xl font-semibold">{result.ml.label}</p>
                        <p className="text-sm text-muted-foreground">{result.ml.confidence.toFixed(1)}%</p>
                      </div>
                      <Progress value={result.ml.confidence} />
                      {result.ml.low_confidence && <p className="text-sm text-amber-600">{t.cnnLowConfidence}</p>}
                      <p className="text-xs text-muted-foreground">{result.source === 'local' ? t.sourceLocal : t.sourceGenkit}</p>
                      {result.sensors && (
                        <p className="text-xs text-muted-foreground">
                          {t.soilUsed}: N {result.sensors.nitrogen ?? '--'} · P {result.sensors.phosphorus ?? '--'} · K{' '}
                          {result.sensors.potassium ?? '--'} · {t.moisture} {result.sensors.moisture ?? '--'}%
                        </p>
                      )}
                    </CardContent>
                  </Card>
                )}

                <Card className="border-primary/50 bg-primary/5">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-accent-foreground font-headline text-primary">
                            <Microscope className="h-6 w-6"/>
                            {t.aiDiagnosis}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 text-foreground/90">
                        <div>
                            <h3 className="font-semibold text-lg mb-1">{t.diagnosis}</h3>
                            <p className="whitespace-pre-wrap">{result.diagnosis}</p>
                        </div>
                        <div>
                            <h3 className="font-semibold text-lg mb-1">{t.potentialCauses}</h3>
                            <p className="whitespace-pre-wrap">{result.potentialCauses}</p>
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-accent/50 bg-accent/5">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-accent font-headline">
                            <Syringe className="h-6 w-6"/>
                            {t.remedySuggestions}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                         <p className="whitespace-pre-wrap text-foreground/90">{result.remedies}</p>
                    </CardContent>
                </Card>

                <Card className="border-blue-500/50 bg-blue-500/5">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-blue-600 font-headline">
                            <FlaskConical className="h-6 w-6"/>
                            {t.fertilizerSuggestions}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <FertilizerControl instructions={result.fertilizers} />
                    </CardContent>
                </Card>

                <Card className="border-cyan-500/50 bg-cyan-500/5">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-cyan-600 font-headline">
                            <Droplets className="h-6 w-6"/>
                            {t.smartSprinklerInstructions}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <SprinklerControl instructions={result.sprinklerInstructions} />
                    </CardContent>
                </Card>
            </div>
        )}
      </div>
    </div>
  );
}
