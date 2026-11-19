import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

/**
 * Facebook sends the login back to fb<appId>://authorize. The browser session already read it;
 * if the router also opens this address, step straight back to where the scorer was.
 */
export default function AuthorizeReturn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return <View style={{ flex: 1 }} />;
}
