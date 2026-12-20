import { useDispatch, useSelector, type TypedUseSelectorHook } from 'react-redux';
import type { Despacho, EstadoRaiz } from './store';

export const useAppDispatch: () => Despacho = useDispatch;
export const useAppSelector: TypedUseSelectorHook<EstadoRaiz> = useSelector;
