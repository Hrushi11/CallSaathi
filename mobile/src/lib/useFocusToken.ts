import {useNavigation} from '@react-navigation/native';
import {useEffect, useState} from 'react';

/**
 * A number that changes each time the screen regains focus. Pass it to a
 * screen as `refreshToken` so it re-reads data another tab may have changed.
 */
export function useFocusToken(): number {
  const navigation = useNavigation();
  const [token, setToken] = useState(0);
  useEffect(
    () => navigation.addListener('focus', () => setToken(t => t + 1)),
    [navigation],
  );
  return token;
}
