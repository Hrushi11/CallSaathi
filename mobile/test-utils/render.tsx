import {render} from '@testing-library/react-native';
import React from 'react';
import {ApiProvider} from '../src/api/ApiProvider';
import {ApiClient} from '../src/api/types';
import {AudioProvider} from '../src/components/AudioProvider';
import {UndoProvider} from '../src/components/UndoBar';
import {ThemeProvider} from '../src/theme/ThemeProvider';

/** Renders a screen inside the providers the app gives it. */
export function renderScreen(
  ui: React.ReactElement,
  client: ApiClient,
  scheme: 'light' | 'dark' = 'light',
) {
  return render(
    <ThemeProvider scheme={scheme}>
      <ApiProvider client={client}>
        <AudioProvider>
          <UndoProvider>{ui}</UndoProvider>
        </AudioProvider>
      </ApiProvider>
    </ThemeProvider>,
  );
}
