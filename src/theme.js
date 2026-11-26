// Sistema visual de la app.
//
// Idea: dos personas = dos colores. Tú siempre eres lavanda y tu pareja siempre es
// amarillo mantequilla (en su celular es al revés: cada uno se ve a sí mismo en lavanda).
// La lavanda también es el color de las acciones, porque las acciones son tuyas.
// Los neutros tienen un leve tinte lavanda para que todo se sienta de la misma familia.
export const C = {
  bg: '#FAF8FD',
  card: '#FFFFFF',
  text: '#25213B',
  muted: '#7E7896',
  faint: '#B3AEC4',
  border: '#ECE8F4',

  // Tú / acciones
  primary: '#6E5FE0',
  primaryDark: '#4F40C2',
  primarySoft: '#EFEBFF',

  // Tu pareja
  partner: '#F4BE45',
  partnerInk: '#6B4A00',
  partnerSoft: '#FFF5DA',

  // Estados (independientes de los colores de persona)
  success: '#2E9E6A',
  successSoft: '#E2F4EA',
  warning: '#D98A12',
  warningSoft: '#FFF1D6',
  danger: '#D9455B',
  dangerSoft: '#FCE8EB',
};

export const shadow = {
  shadowColor: '#3B2E8C',
  shadowOpacity: 0.07,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
};

export const R = { sm: 12, md: 16, lg: 22 };

// Íconos de lugares. Dentro de la app se usa el ícono; el emoji solo va en las notificaciones.
export const PLACE_ICONS = [
  { icon: 'home-heart', emoji: '🏠' },
  { icon: 'school', emoji: '🎓' },
  { icon: 'briefcase', emoji: '💼' },
  { icon: 'dumbbell', emoji: '🏋️' },
  { icon: 'coffee', emoji: '☕' },
  { icon: 'cart', emoji: '🛒' },
  { icon: 'hospital-building', emoji: '🏥' },
  { icon: 'account-group', emoji: '👪' },
  { icon: 'church', emoji: '⛪' },
  { icon: 'silverware-fork-knife', emoji: '🍽️' },
  { icon: 'bus', emoji: '🚌' },
  { icon: 'heart', emoji: '❤️' },
];
export const DEFAULT_PLACE_ICON = 'map-marker';
export const emojiFor = (icon) => PLACE_ICONS.find((p) => p.icon === icon)?.emoji || '📍';

export const RADII = [50, 100, 150, 250, 400];
