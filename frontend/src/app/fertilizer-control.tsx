'use client';

import { useState, useEffect, useContext } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Shrub } from 'lucide-react';
import { controlActuator, useDevice, type Actuator } from '@/lib/device-client';
import { useToast } from '@/hooks/use-toast';
import { LanguageContext } from './language-context';
import { translations } from '@/locales/translations';
import type { SuggestFertilizersOutput } from '@/ai/flows/suggest-fertilizers';

interface FertilizerControlProps {
  instructions: SuggestFertilizersOutput;
}

export function FertilizerControl({ instructions }: FertilizerControlProps) {
  const [nitrogen, setNitrogen] = useState(instructions.nitrogen);
  const [phosphorus, setPhosphorus] = useState(instructions.phosphorus);
  const [potassium, setPotassium] = useState(instructions.potassium);
  const [amount, setAmount] = useState(instructions.amount);
  const [runSeconds, setRunSeconds] = useState(5);
  const { language } = useContext(LanguageContext);
  const t = translations[language];
  const { toast } = useToast();
  const { state, refresh } = useDevice();
  const online = !!state?.device_online;

  const dispense = async (actuator: Actuator) => {
    try {
      await controlActuator(actuator, true, runSeconds);
      toast({ title: `${actuator}: ${t.startSent.replace('{s}', String(runSeconds))}` });
      refresh();
    } catch (e) {
      toast({ variant: 'destructive', title: t.deviceError, description: e instanceof Error ? e.message : '' });
    }
  };

  useEffect(() => {
    setNitrogen(instructions.nitrogen);
    setPhosphorus(instructions.phosphorus);
    setPotassium(instructions.potassium);
    setAmount(instructions.amount);
  }, [instructions]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Manual Control</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="nitrogen-slider" className="font-medium">
              Nitrogen (N): <span className="font-bold">{nitrogen}%</span>
            </label>
            <Slider
              id="nitrogen-slider"
              min={0}
              max={30}
              step={1}
              value={[nitrogen]}
              onValueChange={(value) => setNitrogen(value[0])}
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="phosphorus-slider" className="font-medium">
              Phosphorus (P): <span className="font-bold">{phosphorus}%</span>
            </label>
            <Slider
              id="phosphorus-slider"
              min={0}
              max={30}
              step={1}
              value={[phosphorus]}
              onValueChange={(value) => setPhosphorus(value[0])}
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="potassium-slider" className="font-medium">
              Potassium (K): <span className="font-bold">{potassium}%</span>
            </label>
            <Slider
              id="potassium-slider"
              min={0}
              max={30}
              step={1}
              value={[potassium]}
              onValueChange={(value) => setPotassium(value[0])}
            />
          </div>
           <div className="space-y-2">
            <label htmlFor="amount-slider" className="font-medium">
              Amount: <span className="font-bold">{amount} g/m²</span>
            </label>
            <Slider
              id="amount-slider"
              min={10}
              max={200}
              step={5}
              value={[amount]}
              onValueChange={(value) => setAmount(value[0])}
            />
          </div>
          <div className="space-y-3 border-t pt-4">
            <label htmlFor="run-slider" className="font-medium">
              {t.dispense}: <span className="font-bold">{t.dispenseSeconds} {runSeconds}s</span>
            </label>
            <Slider id="run-slider" min={1} max={30} step={1} value={[runSeconds]} onValueChange={(v) => setRunSeconds(v[0])} />
            <div className="flex gap-2">
              {(['nitrogen', 'phosphorus', 'potassium'] as const).map((a) => (
                <Button key={a} variant="outline" className="flex-1" disabled={!online} onClick={() => dispense(a)}>
                  <Shrub className="mr-1 h-4 w-4" />
                  {a === 'nitrogen' ? 'N' : a === 'phosphorus' ? 'P' : 'K'}
                </Button>
              ))}
            </div>
            {!online && <p className="text-xs text-muted-foreground">{t.relaysNeedDevice}</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>AI Notes</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">{instructions.notes}</p>
        </CardContent>
      </Card>
    </div>
  );
}
