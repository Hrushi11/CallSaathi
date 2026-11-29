import {fireEvent, screen, waitFor} from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import React from 'react';
import {Linking} from 'react-native';
import {createMockClient} from '../src/api/mock';
import {createRestClient, forwardingCode} from '../src/api/rest';
import {ApiClient} from '../src/api/types';
import {openDialler} from '../src/lib/dialler';
import {nationalNumber} from '../src/lib/format';
import {TestCallStep} from '../src/screens/onboarding/FinishSteps';
import {
  ForwardingState,
  idleForwarding,
} from '../src/screens/onboarding/ForwardingStep';
import {GuidedForwardingStep} from '../src/screens/onboarding/GuidedForwardingStep';
import {OnboardingFlow} from '../src/screens/onboarding/OnboardingFlow';
import {renderScreen} from '../test-utils/render';

/** A live client whose server says whether a call has arrived. */
function liveClient(
  reached: () => boolean,
  scenario: 'onboarding' | 'onboardingResume' = 'onboarding',
  timeoutMs = 60,
) {
  const asked: string[] = [];
  const fetchImpl = (async (url: string) => {
    asked.push(url);
    return {
      ok: true,
      status: 200,
      json: async () => ({reached: reached()}),
    } as Response;
  }) as unknown as typeof fetch;
  const api = createRestClient({
    baseUrl: 'http://10.0.0.2:3000',
    token: 't',
    agentNumber: '02048565367',
    fallback: createMockClient(scenario, 0),
    fetchImpl,
    testCall: {timeoutMs, everyMs: 5},
  });
  return {api, asked};
}

function Harness({os, onTest}: {os: string; onTest: () => void}) {
  const [state, setState] = React.useState<ForwardingState>(idleForwarding);
  return (
    <GuidedForwardingStep
      os={os}
      state={state}
      onState={setState}
      onBack={jest.fn()}
      onTest={onTest}
    />
  );
}

beforeEach(() => jest.clearAllMocks());

describe('forwarding codes', () => {
  it('are the three standard codes, pointed at the agent number', () => {
    expect(forwardingCode('busy', '02048565367')).toBe('**67*02048565367#');
    expect(forwardingCode('no_answer', '02048565367')).toBe(
      '**61*02048565367**15#',
    );
    expect(forwardingCode('unreachable', '02048565367')).toBe(
      '**62*02048565367#',
    );
  });

  it('formats an Indian number the way it is dialled', () => {
    expect(nationalNumber('+912048565367')).toBe('02048565367');
    expect(nationalNumber('+17372212163')).toBe('+17372212163');
  });
});

describe('openDialler', () => {
  it('opens the dialler with the code encoded, and says if it could not', async () => {
    const can = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    expect(await openDialler('**67*02048565367#')).toBe(true);
    expect(open).toHaveBeenCalledWith('tel:**67*02048565367%23');
    can.mockResolvedValue(false);
    expect(await openDialler('**67*02048565367#')).toBe(false);
    can.mockResolvedValue(true);
    open.mockRejectedValue(new Error('refused'));
    expect(await openDialler('**67*02048565367#')).toBe(false);
  });
});

describe('GuidedForwardingStep', () => {
  it('walks through busy, no answer and unreachable, one at a time', async () => {
    const onTest = jest.fn();
    const {api} = liveClient(() => false);
    await renderScreen(<Harness os="ios" onTest={onTest} />, api);

    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    expect(screen.getAllByText('When you’re busy').length).toBe(2);
    expect(screen.getByTestId('fwd-code').props.children).toBe(
      '**67*02048565367#',
    );
    expect(screen.getByText('Switch off Wi-Fi calling first.')).toBeTruthy();
    expect(screen.queryByTestId('fwd-test')).toBeNull();

    await fireEvent.press(screen.getByTestId('fwd-done'));
    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    expect(screen.getByTestId('fwd-code').props.children).toBe(
      '**61*02048565367**15#',
    );
    expect(screen.getAllByText('done')).toHaveLength(1);
    expect(screen.queryByText('Switch off Wi-Fi calling first.')).toBeNull();

    await fireEvent.press(screen.getByTestId('fwd-done'));
    expect(screen.getByText('Step 3 of 3')).toBeTruthy();
    expect(screen.getByTestId('fwd-code').props.children).toBe(
      '**62*02048565367#',
    );
    expect(screen.getByText('I’ve done it')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('fwd-done'));
    expect(screen.getAllByText('done')).toHaveLength(3);
    await fireEvent.press(screen.getByTestId('fwd-test'));
    expect(onTest).toHaveBeenCalledTimes(1);
  });

  it('iPhone: copy or type the code; no dialler button, since iOS will not dial it', async () => {
    const {api} = liveClient(() => false);
    await renderScreen(<Harness os="ios" onTest={jest.fn()} />, api);
    expect(
      screen.getByText(/Type this code exactly as shown, or paste it/),
    ).toBeTruthy();
    expect(screen.queryByTestId('fwd-dial')).toBeNull();
    await fireEvent.press(screen.getByText('Copy the code'));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('**67*02048565367#');
    expect(await screen.findByText('Copied')).toBeTruthy();
  });

  it('Android: the dialler opens with the code typed in', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const {api} = liveClient(() => false);
    await renderScreen(<Harness os="android" onTest={jest.fn()} />, api);
    expect(
      screen.getByText('The dialler opens with the code typed in. Press call.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText('Open the dialler'));
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith('tel:**67*02048565367%23'),
    );
  });

  it('Android: says so when the dialler will not take the code', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(false);
    const {api} = liveClient(() => false);
    await renderScreen(<Harness os="android" onTest={jest.fn()} />, api);
    await fireEvent.press(screen.getByText('Open the dialler'));
    expect(
      await screen.findByText(
        'I couldn’t open the dialler. Copy the code and dial it yourself.',
      ),
    ).toBeTruthy();
  });

  it('lets the last step be done again', async () => {
    const {api} = liveClient(() => false);
    await renderScreen(<Harness os="ios" onTest={jest.fn()} />, api);
    for (let i = 0; i < 3; i++) {
      await fireEvent.press(screen.getByTestId('fwd-done'));
    }
    await fireEvent.press(screen.getByTestId('fwd-redo'));
    expect(screen.getByText('Step 3 of 3')).toBeTruthy();
  });
});

describe('the test call, when the user places it', () => {
  const show = (api: ApiClient) =>
    renderScreen(
      <TestCallStep operator="Jio" onPassed={jest.fn()} onByHand={jest.fn()} />,
      api,
    );

  it('waits, then passes only once a call has really reached the agent', async () => {
    let arrived = false;
    const {api, asked} = liveClient(() => arrived, 'onboarding', 5000);
    await show(api);
    expect(screen.getByText('Now call your own number')).toBeTruthy();
    expect(screen.getByText(/decline it/)).toBeTruthy();
    expect(screen.queryByText('Forwarding is working')).toBeNull();
    arrived = true;
    expect(await screen.findByText('Forwarding is working')).toBeTruthy();
    expect(asked[0]).toContain('/v1/forwarding/check?since=');
  });

  it('gives up after the wait and offers only retry or fix, never skip', async () => {
    const {api} = liveClient(() => false);
    await show(api);
    expect(await screen.findByText('That didn’t reach me')).toBeTruthy();
    expect(
      screen.getByText('I waited two minutes and no call reached me.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('test-teach')).toBeNull();
    expect(screen.queryByText(/skip/i)).toBeNull();
  });
});

describe('setup against the real backend', () => {
  it('uses the step-by-step screen and has no SIM picker', async () => {
    const {api} = liveClient(() => true, 'onboardingResume');
    await renderScreen(<OnboardingFlow onDone={jest.fn()} />, api);
    expect(await screen.findByTestId('step-forwarding-guided')).toBeTruthy();
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    expect(screen.queryByTestId('fwd-turn-on')).toBeNull();
    expect(screen.queryByText(/On Jio/)).toBeNull();
  });
});
