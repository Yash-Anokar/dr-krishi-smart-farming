'use client';

import { useContext, useEffect, useState } from 'react';
import { Activity, Droplets, FlaskConical, Wifi, WifiOff, Bug, Sprout } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { LanguageContext } from './language-context';
import { translations } from '@/locales/translations';
import { controlActuator, fetchOptions, saveSettings, useDevice, type Actuator } from '@/lib/device-client';

const ACTUATORS: { id: Actuator; label: string; seconds: number; icon: typeof Droplets }[] = [
  { id: 'water', label: 'Water', seconds: 30, icon: Droplets },
  { id: 'nitrogen', label: 'N', seconds: 5, icon: FlaskConical },
  { id: 'phosphorus', label: 'P', seconds: 5, icon: FlaskConical },
  { id: 'potassium', label: 'K', seconds: 5, icon: FlaskConical },
  { id: 'pesticide', label: 'Pesticide', seconds: 5, icon: Bug },
];

function Stat({ label, value, unit }: { label: string; value: number | null | undefined; unit: string }) {
  return (
    <div className="rounded-lg border bg-card p-3 text-center">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold">
        {value ?? '--'}
        <span className="ml-1 text-xs font-normal text-muted-foreground">{value == null ? '' : unit}</span>
      </p>
    </div>
  );
}

export default function LiveSensors() {
  const { language } = useContext(LanguageContext);
  const t = translations[language];
  const { toast } = useToast();
  const { state, error, refresh } = useDevice();
  const [crops, setCrops] = useState<string[]>([]);
  const [soils, setSoils] = useState<string[]>([]);

  useEffect(() => {
    fetchOptions()
      .then((o) => {
        setCrops(o.crops);
        setSoils(o.soil_colors);
      })
      .catch(() => undefined);
  }, []);

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    try {
      await fn();
      toast({ title: okMsg });
      refresh();
    } catch (e) {
      toast({ variant: 'destructive', title: t.deviceError, description: e instanceof Error ? e.message : '' });
    }
  };

  const r = state?.reading;
  const online = !!state?.device_online;
  const rec = r?.recommendation;
  const settings = state?.settings;

  return (
    <div className="container mx-auto max-w-4xl px-4 pt-8">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 font-headline text-primary">
              <Activity className="h-5 w-5" />
              {t.liveSoilData}
            </CardTitle>
            {error ? (
              <Badge variant="destructive">{t.backendOffline}</Badge>
            ) : online ? (
              <Badge className="gap-1 bg-green-600 hover:bg-green-600">
                <Wifi className="h-3 w-3" /> {t.deviceOnline}
              </Badge>
            ) : (
              <Badge variant="secondary" className="gap-1">
                <WifiOff className="h-3 w-3" /> {t.deviceOffline}
              </Badge>
            )}
          </div>
          <CardDescription>{error ? error : t.liveSoilDescription}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={t.moisture} value={r?.moisture} unit="%" />
            <Stat label="N" value={r?.nitrogen} unit="mg/kg" />
            <Stat label="P" value={r?.phosphorus} unit="mg/kg" />
            <Stat label="K" value={r?.potassium} unit="mg/kg" />
          </div>
          {r?.moisture != null && <Progress value={r.moisture} />}

          {rec && !rec.error && (
            <div className="rounded-lg border border-primary/40 bg-primary/5 p-4">
              <p className="flex items-center gap-2 font-semibold text-primary">
                <Sprout className="h-4 w-4" /> {t.mlFertilizerAdvice}
                <Badge variant="outline">{rec.confidence}%</Badge>
              </p>
              <p className="mt-1 text-sm font-medium">{rec.action.replace(/_/g, ' ')}</p>
              <p className="text-sm text-muted-foreground">{rec.advice}</p>
            </div>
          )}

          {settings && (
            <div className="grid gap-4 md:grid-cols-3">
              <div className="flex items-center justify-between rounded-lg border p-3 md:col-span-1">
                <div>
                  <p className="text-sm font-medium">{t.autoWatering}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.autoWateringHint.replace('{n}', String(settings.moisture_low))}
                  </p>
                </div>
                <Switch
                  checked={settings.mode === 'auto' && settings.auto_water}
                  onCheckedChange={(on) =>
                    run(() => saveSettings({ mode: on ? 'auto' : 'manual', auto_water: on }), t.settingsSaved)
                  }
                />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">{t.crop}</p>
                <Select value={settings.crop} onValueChange={(v) => run(() => saveSettings({ crop: v }), t.settingsSaved)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {crops.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">{t.soilColor}</p>
                <Select
                  value={settings.soil_color}
                  onValueChange={(v) => run(() => saveSettings({ soil_color: v }), t.settingsSaved)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {soils.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-sm font-medium">{t.manualRelays}</p>
            <div className="flex flex-wrap gap-2">
              {ACTUATORS.map(({ id, label, seconds, icon: Icon }) => {
                const isOn = !!r?.relays?.[id];
                return (
                  <Button
                    key={id}
                    variant={isOn ? 'default' : 'outline'}
                    size="sm"
                    disabled={!online}
                    onClick={() =>
                      run(
                        () => controlActuator(id, !isOn, seconds),
                        isOn ? `${label}: ${t.stopSent}` : `${label}: ${t.startSent.replace('{s}', String(seconds))}`
                      )
                    }
                  >
                    <Icon className="mr-1 h-4 w-4" />
                    {label} {isOn ? 'ON' : `${seconds}s`}
                  </Button>
                );
              })}
            </div>
            {!online && !error && <p className="mt-2 text-xs text-muted-foreground">{t.relaysNeedDevice}</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
