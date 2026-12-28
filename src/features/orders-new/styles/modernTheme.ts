import { createTheme, type Theme } from '@mui/material/styles';

const soft = '0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px rgba(15, 23, 42, 0.06)';
const line = 'rgba(148, 163, 184, 0.25)';
const gradient = 'linear-gradient(135deg, #1d4ed8, #0ea5e9)';

export const modernTheme = (outer: Theme): Theme =>
  createTheme(outer, {
    components: {
      MuiPaper: {
        styleOverrides: {
          outlined: { borderColor: line, boxShadow: soft },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            textTransform: 'none',
            fontWeight: 700,
            transition: 'all 0.2s ease',
          },
          contained: {
            backgroundImage: gradient,
            boxShadow: '0 4px 12px rgba(29, 78, 216, 0.25)',
            '&:hover': { boxShadow: '0 8px 18px rgba(29, 78, 216, 0.35)' },
            '&.Mui-disabled': { backgroundImage: 'none', boxShadow: 'none' },
          },
          outlined: { borderColor: line },
        },
      },
      MuiIconButton: {
        styleOverrides: { root: { borderRadius: 10, transition: 'all 0.2s ease' } },
      },
      MuiChip: { styleOverrides: { root: { borderRadius: 999, fontWeight: 700 } } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            transition: 'box-shadow 0.2s ease',
            '& .MuiOutlinedInput-notchedOutline': { borderColor: line },
            '&.Mui-focused': { boxShadow: '0 0 0 4px rgba(14, 165, 233, 0.18)' },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: { borderRadius: 20, boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)' },
        },
      },
      MuiMenu: { styleOverrides: { paper: { borderRadius: 14, boxShadow: soft } } },
      MuiPopover: { styleOverrides: { paper: { borderRadius: 14, boxShadow: soft } } },
      MuiMenuItem: { styleOverrides: { root: { borderRadius: 8, margin: '2px 6px' } } },
      MuiTableCell: {
        styleOverrides: {
          root: { borderBottomColor: line },
          head: { fontWeight: 700, color: '#64748b' },
        },
      },
    },
  });