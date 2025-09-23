/**
 * Station 4 Interactive Training Module
 * Comprehensive training interface for Station 4 operators
 */

import React, { useState, useEffect } from 'react';
import { 
  PlayIcon, 
  PauseIcon, 
  CheckCircleIcon, 
  XCircleIcon,
  BookOpenIcon,
  AcademicCapIcon,
  ChartBarIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { logger } from '../../utils/logger';

interface TrainingStep {
  id: string;
  title: string;
  description: string;
  instructions: string[];
  safetyNotes?: string[];
  validation: {
    type: 'multiple_choice' | 'simulation' | 'knowledge_check';
    question?: string;
    options?: string[];
    correctAnswer?: string | number;
    simulationSteps?: string[];
  };
  resources?: {
    videos?: string[];
    documents?: string[];
    images?: string[];
  };
}

interface TrainingModule {
  id: string;
  title: string;
  description: string;
  duration: number; // in minutes
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  prerequisites: string[];
  steps: TrainingStep[];
  certification: {
    required: boolean;
    passingScore: number;
    validityPeriod: number; // in months
  };
}

interface TrainingProgress {
  moduleId: string;
  currentStep: number;
  completedSteps: number[];
  score: number;
  timeSpent: number;
  lastAccessed: string;
  certification: {
    achieved: boolean;
    date?: string;
    expiryDate?: string;
  };
}

interface Station4TrainingModuleProps {
  moduleId: string;
  onComplete?: (progress: TrainingProgress) => void;
  onCertification?: (certificate: any) => void;
}

export const Station4TrainingModule: React.FC<Station4TrainingModuleProps> = ({
  moduleId,
  onComplete,
  onCertification
}) => {
  const [currentModule, setCurrentModule] = useState<TrainingModule | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [progress, setProgress] = useState<TrainingProgress | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [userAnswers, setUserAnswers] = useState<Record<string, any>>({});
  const [showResults, setShowResults] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Training modules data
  const trainingModules: TrainingModule[] = [
    {
      id: 'station4-basics',
      title: 'Station 4 Basics',
      description: 'Introduction to Station 4 operations and safety procedures',
      duration: 60,
      difficulty: 'beginner',
      prerequisites: [],
      certification: {
        required: true,
        passingScore: 80,
        validityPeriod: 12
      },
      steps: [
        {
          id: 'safety-overview',
          title: 'Safety Overview',
          description: 'Critical safety protocols for Station 4 operations',
          instructions: [
            'Review all safety requirements before starting',
            'Ensure proper PPE is worn at all times',
            'Understand emergency procedures',
            'Know the location of safety equipment'
          ],
          safetyNotes: [
            '⚠️ NEVER touch panels during high voltage testing',
            '⚠️ ALWAYS verify equipment grounding',
            '⚠️ Maintain 3-foot clearance zones',
            '⚠️ Follow lockout/tagout procedures'
          ],
          validation: {
            type: 'knowledge_check',
            question: 'What is the minimum clearance required during high pot testing?',
            options: ['1 foot', '2 feet', '3 feet', '5 feet'],
            correctAnswer: 2
          }
        },
        {
          id: 'equipment-introduction',
          title: 'Equipment Introduction',
          description: 'Overview of Station 4 equipment and their functions',
          instructions: [
            'Identify all equipment at Station 4',
            'Understand the purpose of each piece of equipment',
            'Learn equipment operating parameters',
            'Review equipment safety features'
          ],
          validation: {
            type: 'multiple_choice',
            question: 'Which equipment is used for high voltage safety testing?',
            options: ['EL Test Equipment', 'High Pot Tester', 'Sticker Printer', 'Solar Simulator'],
            correctAnswer: 1
          },
          resources: {
            videos: ['equipment-overview.mp4'],
            images: ['high-pot-tester.jpg', 'el-equipment.jpg', 'printer.jpg']
          }
        },
        {
          id: 'workflow-overview',
          title: 'Workflow Overview',
          description: 'Understanding the complete Station 4 workflow',
          instructions: [
            'Review the 7-step workflow process',
            'Understand the purpose of each step',
            'Learn about data validation requirements',
            'Practice workflow navigation'
          ],
          validation: {
            type: 'simulation',
            simulationSteps: [
              'Scan panel barcode',
              'Enter performance data',
              'Perform high pot test',
              'Complete quality inspection',
              'Print sticker',
              'Complete workflow'
            ]
          }
        }
      ]
    },
    {
      id: 'performance-testing',
      title: 'Performance Testing Procedures',
      description: 'Detailed procedures for performance data entry and validation',
      duration: 90,
      difficulty: 'intermediate',
      prerequisites: ['station4-basics'],
      certification: {
        required: true,
        passingScore: 85,
        validityPeriod: 12
      },
      steps: [
        {
          id: 'data-entry',
          title: 'Performance Data Entry',
          description: 'Accurate entry of performance test data',
          instructions: [
            'Verify test equipment calibration',
            'Enter wattage measurements accurately',
            'Record voltage and current values',
            'Calculate efficiency and fill factor',
            'Validate data against specifications'
          ],
          validation: {
            type: 'simulation',
            simulationSteps: [
              'Enter wattage: 425.5W',
              'Enter Vmp: 36.2V',
              'Enter Imp: 11.8A',
              'Enter Voc: 42.1V',
              'Enter Isc: 12.5A',
              'Verify efficiency calculation',
              'Submit data'
            ]
          }
        },
        {
          id: 'data-validation',
          title: 'Data Validation',
          description: 'Understanding validation criteria and error handling',
          instructions: [
            'Review panel type specifications',
            'Check minimum efficiency requirements',
            'Validate fill factor calculations',
            'Handle validation errors appropriately'
          ],
          validation: {
            type: 'knowledge_check',
            question: 'What is the minimum efficiency requirement for 72-cell panels?',
            options: ['16.0%', '17.0%', '17.5%', '18.0%'],
            correctAnswer: 2
          }
        }
      ]
    },
    {
      id: 'high-pot-testing',
      title: 'High Pot Testing Procedures',
      description: 'Safe execution of high voltage safety testing',
      duration: 120,
      difficulty: 'advanced',
      prerequisites: ['station4-basics', 'performance-testing'],
      certification: {
        required: true,
        passingScore: 90,
        validityPeriod: 6
      },
      steps: [
        {
          id: 'safety-preparation',
          title: 'Safety Preparation',
          description: 'Pre-test safety checks and equipment setup',
          instructions: [
            'Verify equipment grounding',
            'Check safety interlocks',
            'Ensure proper clearance zones',
            'Confirm test voltage setting (1500V DC)',
            'Verify test duration (60 seconds)'
          ],
          safetyNotes: [
            '⚠️ CRITICAL: Verify grounding before testing',
            '⚠️ CRITICAL: Check safety interlocks',
            '⚠️ CRITICAL: Maintain clearance zones',
            '⚠️ CRITICAL: Use proper PPE'
          ],
          validation: {
            type: 'multiple_choice',
            question: 'What is the standard test voltage for high pot testing?',
            options: ['1000V DC', '1500V DC', '2000V DC', '2500V DC'],
            correctAnswer: 1
          }
        },
        {
          id: 'test-execution',
          title: 'Test Execution',
          description: 'Proper execution of high pot test procedures',
          instructions: [
            'Apply test voltage gradually',
            'Monitor leakage current continuously',
            'Record test parameters',
            'Verify automatic discharge',
            'Document test results'
          ],
          validation: {
            type: 'simulation',
            simulationSteps: [
              'Set test voltage to 1500V DC',
              'Set test duration to 60 seconds',
              'Start test sequence',
              'Monitor leakage current',
              'Record test result',
              'Verify automatic discharge'
            ]
          }
        },
        {
          id: 'result-interpretation',
          title: 'Result Interpretation',
          description: 'Understanding and interpreting test results',
          instructions: [
            'Understand pass/fail criteria',
            'Interpret leakage current readings',
            'Handle test failures appropriately',
            'Document test results accurately'
          ],
          validation: {
            type: 'knowledge_check',
            question: 'What is the maximum acceptable leakage current for a pass result?',
            options: ['0.5 mA', '1.0 mA', '1.5 mA', '2.0 mA'],
            correctAnswer: 1
          }
        }
      ]
    }
  ];

  useEffect(() => {
    loadTrainingModule();
  }, [moduleId]);

  const loadTrainingModule = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const module = trainingModules.find(m => m.id === moduleId);
      if (!module) {
        throw new Error(`Training module '${moduleId}' not found`);
      }

      setCurrentModule(module);

      // Load progress from localStorage
      const savedProgress = localStorage.getItem(`training_progress_${moduleId}`);
      if (savedProgress) {
        setProgress(JSON.parse(savedProgress));
      } else {
        setProgress({
          moduleId,
          currentStep: 0,
          completedSteps: [],
          score: 0,
          timeSpent: 0,
          lastAccessed: new Date().toISOString(),
          certification: { achieved: false }
        });
      }

      logger.info('Training module loaded successfully', { moduleId });
    } catch (error) {
      logger.error('Error loading training module', { error: error.message, moduleId });
      setError('Failed to load training module');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStepComplete = (stepId: string, answer: any, isCorrect: boolean) => {
    if (!progress || !currentModule) return;

    setUserAnswers(prev => ({ ...prev, [stepId]: answer }));

    const updatedProgress: TrainingProgress = {
      ...progress,
      completedSteps: [...progress.completedSteps, currentStepIndex],
      score: isCorrect ? progress.score + 1 : progress.score,
      timeSpent: progress.timeSpent + 5, // Estimate 5 minutes per step
      lastAccessed: new Date().toISOString()
    };

    setProgress(updatedProgress);
    localStorage.setItem(`training_progress_${moduleId}`, JSON.stringify(updatedProgress));

    // Check if module is complete
    if (updatedProgress.completedSteps.length === currentModule.steps.length) {
      handleModuleComplete(updatedProgress);
    }
  };

  const handleModuleComplete = (finalProgress: TrainingProgress) => {
    const passingScore = (finalProgress.score / currentModule!.steps.length) * 100;
    const achieved = passingScore >= currentModule!.certification.passingScore;

    const completedProgress: TrainingProgress = {
      ...finalProgress,
      certification: {
        achieved,
        date: achieved ? new Date().toISOString() : undefined,
        expiryDate: achieved ? new Date(Date.now() + currentModule!.certification.validityPeriod * 30 * 24 * 60 * 60 * 1000).toISOString() : undefined
      }
    };

    setProgress(completedProgress);
    localStorage.setItem(`training_progress_${moduleId}`, JSON.stringify(completedProgress));

    if (achieved) {
      generateCertificate(completedProgress);
    }

    onComplete?.(completedProgress);
  };

  const generateCertificate = (progress: TrainingProgress) => {
    const certificate = {
      moduleId,
      moduleTitle: currentModule!.title,
      operatorId: 'current-user', // Would come from auth context
      completionDate: progress.certification.date,
      expiryDate: progress.certification.expiryDate,
      score: (progress.score / currentModule!.steps.length) * 100,
      validityPeriod: currentModule!.certification.validityPeriod
    };

    onCertification?.(certificate);
  };

  const nextStep = () => {
    if (currentModule && currentStepIndex < currentModule.steps.length - 1) {
      setCurrentStepIndex(currentStepIndex + 1);
      setShowResults(false);
    }
  };

  const previousStep = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(currentStepIndex - 1);
      setShowResults(false);
    }
  };

  const renderValidation = (step: TrainingStep) => {
    const { validation } = step;

    switch (validation.type) {
      case 'multiple_choice':
        return (
          <div className="space-y-4">
            <h4 className="text-lg font-medium text-gray-900">{validation.question}</h4>
            <div className="space-y-2">
              {validation.options?.map((option, index) => (
                <button
                  key={index}
                  onClick={() => handleStepComplete(step.id, index, index === validation.correctAnswer)}
                  className="w-full p-3 text-left border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        );

      case 'knowledge_check':
        return (
          <div className="space-y-4">
            <h4 className="text-lg font-medium text-gray-900">{validation.question}</h4>
            <div className="space-y-2">
              {validation.options?.map((option, index) => (
                <button
                  key={index}
                  onClick={() => handleStepComplete(step.id, index, index === validation.correctAnswer)}
                  className="w-full p-3 text-left border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        );

      case 'simulation':
        return (
          <div className="space-y-4">
            <h4 className="text-lg font-medium text-gray-900">Interactive Simulation</h4>
            <div className="bg-gray-50 p-4 rounded-lg">
              <p className="text-sm text-gray-600 mb-3">Follow these steps in order:</p>
              <ol className="space-y-2">
                {validation.simulationSteps?.map((simStep, index) => (
                  <li key={index} className="flex items-center space-x-2">
                    <span className="w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-sm font-medium">
                      {index + 1}
                    </span>
                    <span className="text-gray-700">{simStep}</span>
                  </li>
                ))}
              </ol>
            </div>
            <Button
              onClick={() => handleStepComplete(step.id, 'completed', true)}
              className="w-full"
            >
              Complete Simulation
            </Button>
          </div>
        );

      default:
        return null;
    }
  };

  if (isLoading) {
    return (
      <Card className="p-6">
        <div className="flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-3 text-gray-600">Loading training module...</span>
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="p-6">
        <div className="flex items-center text-red-600">
          <ExclamationTriangleIcon className="h-8 w-8 mr-3" />
          <div>
            <h3 className="text-lg font-medium">Error Loading Training</h3>
            <p className="text-red-600">{error}</p>
            <Button onClick={loadTrainingModule} variant="outline" className="mt-3">
              Retry
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  if (!currentModule || !progress) {
    return (
      <Card className="p-6">
        <div className="text-center text-gray-500">
          <BookOpenIcon className="h-12 w-12 mx-auto mb-3" />
          <p>Training module not found</p>
        </div>
      </Card>
    );
  }

  const currentStep = currentModule.steps[currentStepIndex];
  const progressPercentage = (progress.completedSteps.length / currentModule.steps.length) * 100;
  const scorePercentage = currentModule.steps.length > 0 ? (progress.score / currentModule.steps.length) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{currentModule.title}</h1>
            <p className="text-gray-600 mt-1">{currentModule.description}</p>
            <div className="flex items-center space-x-4 mt-2">
              <span className="text-sm text-gray-500">
                Duration: {currentModule.duration} minutes
              </span>
              <span className="text-sm text-gray-500">
                Difficulty: {currentModule.difficulty}
              </span>
              {progress.certification.achieved && (
                <span className="flex items-center text-green-600 text-sm">
                  <CheckCircleIcon className="h-4 w-4 mr-1" />
                  Certified
                </span>
              )}
            </div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-blue-600">
              {Math.round(scorePercentage)}%
            </div>
            <div className="text-sm text-gray-500">Score</div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-sm text-gray-600 mb-1">
            <span>Progress</span>
            <span>{progress.completedSteps.length} / {currentModule.steps.length} steps</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div 
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${progressPercentage}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Current Step */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              Step {currentStepIndex + 1}: {currentStep.title}
            </h2>
            <p className="text-gray-600 mt-1">{currentStep.description}</p>
          </div>
          <div className="flex items-center space-x-2">
            {progress.completedSteps.includes(currentStepIndex) ? (
              <CheckCircleIcon className="h-6 w-6 text-green-500" />
            ) : (
              <div className="w-6 h-6 border-2 border-gray-300 rounded-full"></div>
            )}
          </div>
        </div>

        {/* Instructions */}
        <div className="mb-6">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Instructions</h3>
          <ol className="space-y-2">
            {currentStep.instructions.map((instruction, index) => (
              <li key={index} className="flex items-start space-x-2">
                <span className="w-5 h-5 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-sm font-medium mt-0.5">
                  {index + 1}
                </span>
                <span className="text-gray-700">{instruction}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Safety Notes */}
        {currentStep.safetyNotes && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <h3 className="text-lg font-medium text-red-900 mb-3 flex items-center">
              <ExclamationTriangleIcon className="h-5 w-5 mr-2" />
              Safety Notes
            </h3>
            <ul className="space-y-1">
              {currentStep.safetyNotes.map((note, index) => (
                <li key={index} className="text-red-800">{note}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Validation */}
        {!progress.completedSteps.includes(currentStepIndex) && (
          <div className="border-t pt-6">
            {renderValidation(currentStep)}
          </div>
        )}

        {/* Results */}
        {progress.completedSteps.includes(currentStepIndex) && (
          <div className="border-t pt-6">
            <div className="flex items-center text-green-600">
              <CheckCircleIcon className="h-6 w-6 mr-2" />
              <span className="font-medium">Step completed successfully!</span>
            </div>
          </div>
        )}

        {/* Navigation */}
        <div className="flex items-center justify-between mt-6 pt-6 border-t">
          <Button
            onClick={previousStep}
            disabled={currentStepIndex === 0}
            variant="outline"
          >
            Previous
          </Button>
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-500">
              {currentStepIndex + 1} of {currentModule.steps.length}
            </span>
          </div>
          <Button
            onClick={nextStep}
            disabled={currentStepIndex === currentModule.steps.length - 1}
          >
            Next
          </Button>
        </div>
      </Card>

      {/* Resources */}
      {currentStep.resources && (
        <Card className="p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Additional Resources</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {currentStep.resources.videos && (
              <div>
                <h4 className="font-medium text-gray-700 mb-2">Videos</h4>
                <ul className="space-y-1">
                  {currentStep.resources.videos.map((video, index) => (
                    <li key={index}>
                      <a href={`/training/videos/${video}`} className="text-blue-600 hover:underline">
                        {video.replace('.mp4', '')}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {currentStep.resources.documents && (
              <div>
                <h4 className="font-medium text-gray-700 mb-2">Documents</h4>
                <ul className="space-y-1">
                  {currentStep.resources.documents.map((doc, index) => (
                    <li key={index}>
                      <a href={`/training/docs/${doc}`} className="text-blue-600 hover:underline">
                        {doc.replace('.pdf', '')}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {currentStep.resources.images && (
              <div>
                <h4 className="font-medium text-gray-700 mb-2">Images</h4>
                <ul className="space-y-1">
                  {currentStep.resources.images.map((image, index) => (
                    <li key={index}>
                      <a href={`/training/images/${image}`} className="text-blue-600 hover:underline">
                        {image.replace('.jpg', '')}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Module Complete */}
      {progress.completedSteps.length === currentModule.steps.length && (
        <Card className="p-6 bg-green-50 border-green-200">
          <div className="text-center">
            <CheckCircleIcon className="h-16 w-16 text-green-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-green-900 mb-2">
              Module Complete!
            </h2>
            <p className="text-green-700 mb-4">
              You have successfully completed the {currentModule.title} training module.
            </p>
            <div className="text-lg font-medium text-green-800 mb-4">
              Final Score: {Math.round(scorePercentage)}%
            </div>
            {progress.certification.achieved ? (
              <div className="text-green-700">
                <p className="font-medium">🎉 Certification Achieved!</p>
                <p className="text-sm">
                  Valid until: {progress.certification.expiryDate ? 
                    new Date(progress.certification.expiryDate).toLocaleDateString() : 
                    'N/A'
                  }
                </p>
              </div>
            ) : (
              <div className="text-red-700">
                <p className="font-medium">❌ Certification Not Achieved</p>
                <p className="text-sm">
                  Minimum required score: {currentModule.certification.passingScore}%
                </p>
                <Button 
                  onClick={() => {
                    setCurrentStepIndex(0);
                    setProgress({
                      ...progress,
                      completedSteps: [],
                      score: 0,
                      certification: { achieved: false }
                    });
                  }}
                  className="mt-3"
                >
                  Retake Module
                </Button>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
};

export default Station4TrainingModule;
