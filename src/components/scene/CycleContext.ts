import { createContext } from 'react';
import type { Cycle } from '@/lib/adventure/cycle';

export const CycleContext=createContext<Cycle|null>(null);
