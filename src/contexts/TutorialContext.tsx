import React, { createContext, useContext, useState } from 'react';

export interface TutorialStep {
  id: string;
  targetId: string;
  titleKey: string;
  descriptionKey: string;
  position: 'top' | 'bottom' | 'left' | 'right' | 'center';
  chapterId?: number;
  route?: string;
}

interface TutorialContextType {
  isActive: boolean;
  currentStepIndex: number;
  steps: TutorialStep[];
  startTutorial: () => void;
  stopTutorial: () => void;
  nextStep: () => void;
  prevStep: () => void;
  goToStep: (index: number) => void;
  isCompleted: boolean;
}

const TutorialContext = createContext<TutorialContextType | undefined>(undefined);

export const TutorialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isActive, setIsActive] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isCompleted, setIsCompleted] = useState(() => {
    try {
      return localStorage.getItem('goguma_tutorial_completed') === 'true';
    } catch {
      return false;
    }
  });

  const steps: TutorialStep[] = [
    {
      id: 'welcome',
      targetId: 'workspace-header',
      titleKey: 'onboarding_welcome_title',
      descriptionKey: 'onboarding_welcome_desc',
      position: 'center',
      chapterId: 1,
      route: '/workspace',
    },
    {
      id: 'strategic-context',
      targetId: 'vision-context-section',
      titleKey: 'onboarding_context_title',
      descriptionKey: 'onboarding_context_desc',
      position: 'bottom',
      chapterId: 1,
      route: '/workspace',
    },
    {
      id: 'platform-config',
      targetId: 'application-type-section',
      titleKey: 'onboarding_platform_title',
      descriptionKey: 'onboarding_platform_desc',
      position: 'top',
      chapterId: 1,
      route: '/workspace',
    },
    {
      id: 'sdd-dispatch',
      targetId: 'dispatch-button',
      titleKey: 'onboarding_dispatch_title',
      descriptionKey: 'onboarding_dispatch_desc',
      position: 'left',
      chapterId: 9,
      route: '/workspace',
    },
  ];

  const startTutorial = () => {
    setCurrentStepIndex(0);
    setIsActive(true);
  };

  const stopTutorial = () => {
    setIsActive(false);
    setIsCompleted(true);
    try {
      localStorage.setItem('goguma_tutorial_completed', 'true');
    } catch {
      // ignore storage error
    }
  };

  const nextStep = () => {
    if (currentStepIndex < steps.length - 1) {
      setCurrentStepIndex(currentStepIndex + 1);
    } else {
      stopTutorial();
    }
  };

  const prevStep = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(currentStepIndex - 1);
    }
  };

  const goToStep = (index: number) => {
    if (index >= 0 && index < steps.length) {
      setCurrentStepIndex(index);
    }
  };

  return (
    <TutorialContext.Provider
      value={{
        isActive,
        currentStepIndex,
        steps,
        startTutorial,
        stopTutorial,
        nextStep,
        prevStep,
        goToStep,
        isCompleted,
      }}
    >
      {children}
    </TutorialContext.Provider>
  );
};

export const useTutorial = () => {
  const context = useContext(TutorialContext);
  if (context === undefined) {
    throw new Error('useTutorial must be used within a TutorialProvider');
  }
  return context;
};
