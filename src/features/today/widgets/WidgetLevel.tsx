import { createContext, useContext } from 'react';
import type { WidgetLevel } from '../../../services/widgets/layout';

/** Detailstufe des Widgets, in dem eine Karte gerade steht (1 = nur Wichtiges, 2 = normal, 3 = ausführlich). */
export const WidgetLevelContext = createContext<WidgetLevel>(2);
export const useWidgetLevel = () => useContext(WidgetLevelContext);
