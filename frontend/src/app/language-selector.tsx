'use client';

import { useContext } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LanguageContext } from './language-context';

export default function LanguageSelector() {
  const { language, setLanguage } = useContext(LanguageContext);

  return (
    <Select value={language} onValueChange={(value) => setLanguage(value as 'en' | 'hi' | 'mr')}>
      <SelectTrigger className="w-[130px]">
        <SelectValue placeholder="Language" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="en">English</SelectItem>
        <SelectItem value="hi">हिन्दी</SelectItem>
        <SelectItem value="mr">मराठी</SelectItem>
      </SelectContent>
    </Select>
  );
}
