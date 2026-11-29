import React, {useCallback, useEffect} from 'react';
import {Modal} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {useLoad} from '../../lib/useLoad';
import {PutThroughScreen} from './PutThroughScreen';

/**
 * Shows the put-through screen over the app while a put-through is ringing.
 * On real data the app asks the server every few seconds whether a call is
 * being put through; on a finished product the incoming call itself would
 * raise it (native, later part).
 */
const POLL_MS = 4000;

export function IncomingHost() {
  const api = useApi();
  const fetcher = useCallback(() => api.getIncoming(), [api]);
  const {state, setState} = useLoad(fetcher);
  const call = state.phase === 'ready' ? state.data : null;
  const showing = call !== null;
  useEffect(() => {
    if (!api.live || showing) {
      return;
    }
    const timer = setInterval(() => {
      api
        .getIncoming()
        .then(data => {
          if (data) {
            setState({phase: 'ready', data});
          }
        })
        .catch(() => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [api, showing, setState]);
  if (!call) {
    return null;
  }
  const choose = (choice: 'answer' | 'message') => {
    setState({phase: 'ready', data: null});
    api.answerIncoming(call.id, choice).catch(() => {});
  };
  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => choose('message')}>
      <PutThroughScreen
        call={call}
        onAnswer={() => choose('answer')}
        onMessage={() => choose('message')}
      />
    </Modal>
  );
}
