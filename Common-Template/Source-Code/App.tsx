import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { LoadingView } from './src/components/UI';
import { ForgotPasswordScreen, LoginScreen, RegisterScreen } from './src/screens/AuthScreens';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { MachineDetailScreen, MachineFormScreen, MachineListScreen } from './src/screens/MachinesScreens';
import { AddServiceScreen, ServiceDetailScreen, ServiceHistoryScreen } from './src/screens/ServicingScreens';
import { BreakdownDetailScreen, BreakdownListScreen, ReportBreakdownScreen } from './src/screens/BreakdownScreens';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { colors } from './src/theme/tokens';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MachinesStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="MachineList" component={MachineListScreen} options={{ title: 'Machines' }} />
      <Stack.Screen name="MachineDetail" component={MachineDetailScreen} options={{ title: 'Machine Details' }} />
      <Stack.Screen name="MachineForm" component={MachineFormScreen} options={{ title: 'Save Machine' }} />
    </Stack.Navigator>
  );
}

function ServicingStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="ServiceHistory" component={ServiceHistoryScreen} options={{ title: 'Service History' }} />
      <Stack.Screen name="AddService" component={AddServiceScreen} options={{ title: 'Add Service' }} />
      <Stack.Screen name="ServiceDetail" component={ServiceDetailScreen} options={{ title: 'Service Details' }} />
    </Stack.Navigator>
  );
}

function BreakdownsStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="BreakdownList" component={BreakdownListScreen} options={{ title: 'Breakdowns' }} />
      <Stack.Screen name="ReportBreakdown" component={ReportBreakdownScreen} options={{ title: 'Report Breakdown' }} />
      <Stack.Screen name="BreakdownDetail" component={BreakdownDetailScreen} options={{ title: 'Breakdown Details' }} />
    </Stack.Navigator>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Machines" component={MachinesStack} options={{ headerShown: false }} />
      <Tab.Screen name="Servicing" component={ServicingStack} options={{ headerShown: false }} />
      <Tab.Screen name="Notifications" component={NotificationsScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingView label="Starting WorkshopCare..." />;

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user ? (
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} />
            <Stack.Screen name="Breakdowns" component={BreakdownsStack} />
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} options={{ headerShown: true, title: 'Register' }} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ headerShown: true, title: 'Reset Password' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
