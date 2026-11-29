import React, {createContext, useContext} from 'react';
import {createMockClient} from './mock';
import {ApiClient} from './types';

const ApiContext = createContext<ApiClient>(createMockClient());

export function ApiProvider({
  client,
  children,
}: {
  client: ApiClient;
  children: React.ReactNode;
}) {
  return <ApiContext.Provider value={client}>{children}</ApiContext.Provider>;
}

export function useApi(): ApiClient {
  return useContext(ApiContext);
}
