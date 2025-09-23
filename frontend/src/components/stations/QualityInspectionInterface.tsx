/**
 * Quality Inspection Interface Component
 * Comprehensive quality inspection system with visual inspection and scoring
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  EyeIcon,
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  DocumentTextIcon,
  CameraIcon,
  MagnifyingGlassIcon,
  ClipboardDocumentCheckIcon,
  StarIcon,
  ChartBarIcon,
  ClockIcon
} from '@heroicons/react/24/outline';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { LoadingSpinner } from '../ui/LoadingSpinner';

export interface QualityCriteria {
  id: string;
  name: string;
  description: string;
  weight: number;
  category: 'visual' | 'structural' | 'electrical' | 'safety';
  required: boolean;
  options: Array<{
    value: string;
    label: string;
    score: number;
    description: string;
  }>;
}

export interface QualityInspectionResult {
  inspectionId: string;
  panelId: string;
  operatorId: string;
  timestamp: string;
  overallScore: number;
  categoryScores: {
    visual: number;
    structural: number;
    electrical: number;
    safety: number;
  };
  criteriaResults: Array<{
    criteriaId: string;
    selectedOption: string;
    score: number;
    notes: string;
    images?: string[];
  }>;
  finalAssessment: 'pass' | 'fail' | 'conditional';
  recommendations: string[];
  inspectorNotes: string;
  nextInspectionDate?: string;
}

export interface InspectionTemplate {
  id: string;
  name: string;
  panelType: string;
  version: string;
  criteria: QualityCriteria[];
  passThreshold: number;
  conditionalThreshold: number;
}

interface QualityInspectionInterfaceProps {
  panelId: string;
  panelType: string;
  operatorId: string;
  onInspectionComplete: (result: QualityInspectionResult) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  className?: string;
}

// Quality inspection templates based on panel type
const getInspectionTemplate = (panelType: string): InspectionTemplate => {
  const templates: Record<string, InspectionTemplate> = {
    '36': {
      id: 'template-36',
      name: '36W Panel Quality Inspection',
      panelType: '36',
      version: '1.2',
      passThreshold: 85,
      conditionalThreshold: 70,
      criteria: [
        {
          id: 'cell-integrity',
          name: 'Cell Integrity',
          description: 'Visual inspection of solar cells for cracks, discoloration, or damage',
          weight: 25,
          category: 'visual',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'No visible defects' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor acceptable defects' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some minor defects' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant defects' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Critical defects' }
          ]
        },
        {
          id: 'frame-inspection',
          name: 'Frame Inspection',
          description: 'Check frame for proper alignment, corrosion, and structural integrity',
          weight: 20,
          category: 'structural',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Perfect alignment, no corrosion' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor alignment issues' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some alignment or minor corrosion' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant issues' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Structural problems' }
          ]
        },
        {
          id: 'glass-quality',
          name: 'Glass Quality',
          description: 'Inspect glass surface for scratches, chips, or contamination',
          weight: 15,
          category: 'visual',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Crystal clear, no defects' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor acceptable scratches' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some scratches or minor contamination' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant glass issues' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Critical glass damage' }
          ]
        },
        {
          id: 'junction-box',
          name: 'Junction Box',
          description: 'Inspect junction box for proper sealing and cable management',
          weight: 15,
          category: 'electrical',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Perfect sealing, clean cables' },
            { value: 'good', label: 'Good', score: 90, description: 'Good sealing, minor cable issues' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Acceptable sealing' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Sealing concerns' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Poor sealing or cable damage' }
          ]
        },
        {
          id: 'lamination',
          name: 'Lamination Quality',
          description: 'Check lamination for bubbles, delamination, or unevenness',
          weight: 15,
          category: 'structural',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Perfect lamination' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor acceptable bubbles' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some minor lamination issues' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant lamination problems' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Critical lamination defects' }
          ]
        },
        {
          id: 'safety-compliance',
          name: 'Safety Compliance',
          description: 'Verify all safety markings, certifications, and compliance indicators',
          weight: 10,
          category: 'safety',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'All markings clear and compliant' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor marking issues' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some marking concerns' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant compliance issues' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Non-compliant' }
          ]
        }
      ]
    },
    '72': {
      id: 'template-72',
      name: '72W Panel Quality Inspection',
      panelType: '72',
      version: '1.3',
      passThreshold: 85,
      conditionalThreshold: 70,
      criteria: [
        {
          id: 'cell-integrity',
          name: 'Cell Integrity',
          description: 'Visual inspection of solar cells for cracks, discoloration, or damage',
          weight: 25,
          category: 'visual',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'No visible defects' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor acceptable defects' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some minor defects' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant defects' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Critical defects' }
          ]
        },
        {
          id: 'frame-inspection',
          name: 'Frame Inspection',
          description: 'Check frame for proper alignment, corrosion, and structural integrity',
          weight: 20,
          category: 'structural',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Perfect alignment, no corrosion' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor alignment issues' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some alignment or minor corrosion' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant issues' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Structural problems' }
          ]
        },
        {
          id: 'glass-quality',
          name: 'Glass Quality',
          description: 'Inspect glass surface for scratches, chips, or contamination',
          weight: 15,
          category: 'visual',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Crystal clear, no defects' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor acceptable scratches' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some scratches or minor contamination' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant glass issues' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Critical glass damage' }
          ]
        },
        {
          id: 'junction-box',
          name: 'Junction Box',
          description: 'Inspect junction box for proper sealing and cable management',
          weight: 15,
          category: 'electrical',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Perfect sealing, clean cables' },
            { value: 'good', label: 'Good', score: 90, description: 'Good sealing, minor cable issues' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Acceptable sealing' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Sealing concerns' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Poor sealing or cable damage' }
          ]
        },
        {
          id: 'lamination',
          name: 'Lamination Quality',
          description: 'Check lamination for bubbles, delamination, or unevenness',
          weight: 15,
          category: 'structural',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Perfect lamination' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor acceptable bubbles' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some minor lamination issues' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant lamination problems' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Critical lamination defects' }
          ]
        },
        {
          id: 'safety-compliance',
          name: 'Safety Compliance',
          description: 'Verify all safety markings, certifications, and compliance indicators',
          weight: 10,
          category: 'safety',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'All markings clear and compliant' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor marking issues' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some marking concerns' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant compliance issues' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Non-compliant' }
          ]
        }
      ]
    },
    '144': {
      id: 'template-144',
      name: '144W Panel Quality Inspection',
      panelType: '144',
      version: '1.4',
      passThreshold: 90,
      conditionalThreshold: 75,
      criteria: [
        {
          id: 'cell-integrity',
          name: 'Cell Integrity',
          description: 'Visual inspection of solar cells for cracks, discoloration, or damage',
          weight: 30,
          category: 'visual',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'No visible defects' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor acceptable defects' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some minor defects' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant defects' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Critical defects' }
          ]
        },
        {
          id: 'frame-inspection',
          name: 'Frame Inspection',
          description: 'Check frame for proper alignment, corrosion, and structural integrity',
          weight: 25,
          category: 'structural',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Perfect alignment, no corrosion' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor alignment issues' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some alignment or minor corrosion' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant issues' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Structural problems' }
          ]
        },
        {
          id: 'glass-quality',
          name: 'Glass Quality',
          description: 'Inspect glass surface for scratches, chips, or contamination',
          weight: 20,
          category: 'visual',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Crystal clear, no defects' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor acceptable scratches' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some scratches or minor contamination' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant glass issues' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Critical glass damage' }
          ]
        },
        {
          id: 'junction-box',
          name: 'Junction Box',
          description: 'Inspect junction box for proper sealing and cable management',
          weight: 15,
          category: 'electrical',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Perfect sealing, clean cables' },
            { value: 'good', label: 'Good', score: 90, description: 'Good sealing, minor cable issues' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Acceptable sealing' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Sealing concerns' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Poor sealing or cable damage' }
          ]
        },
        {
          id: 'lamination',
          name: 'Lamination Quality',
          description: 'Check lamination for bubbles, delamination, or unevenness',
          weight: 10,
          category: 'structural',
          required: true,
          options: [
            { value: 'excellent', label: 'Excellent', score: 100, description: 'Perfect lamination' },
            { value: 'good', label: 'Good', score: 90, description: 'Minor acceptable bubbles' },
            { value: 'fair', label: 'Fair', score: 70, description: 'Some minor lamination issues' },
            { value: 'poor', label: 'Poor', score: 40, description: 'Significant lamination problems' },
            { value: 'fail', label: 'Fail', score: 0, description: 'Critical lamination defects' }
          ]
        }
      ]
    }
  };

  return templates[panelType] || templates['72'];
};

export default function QualityInspectionInterface({
  panelId,
  panelType,
  operatorId,
  onInspectionComplete,
  onCancel,
  isLoading = false,
  className = ''
}: QualityInspectionInterfaceProps) {
  const [template] = useState<InspectionTemplate>(() => getInspectionTemplate(panelType));
  const [criteriaResults, setCriteriaResults] = useState<Record<string, { option: string; notes: string; images: string[] }>>({});
  const [inspectorNotes, setInspectorNotes] = useState('');
  const [currentCriteriaIndex, setCurrentCriteriaIndex] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Calculate overall score
  const calculateScore = useCallback(() => {
    let totalWeightedScore = 0;
    let totalWeight = 0;

    template.criteria.forEach(criteria => {
      const result = criteriaResults[criteria.id];
      if (result && result.option) {
        const option = criteria.options.find(opt => opt.value === result.option);
        if (option) {
          totalWeightedScore += (option.score * criteria.weight);
          totalWeight += criteria.weight;
        }
      }
    });

    return totalWeight > 0 ? Math.round(totalWeightedScore / totalWeight) : 0;
  }, [criteriaResults, template]);

  // Calculate category scores
  const calculateCategoryScores = useCallback(() => {
    const categories = ['visual', 'structural', 'electrical', 'safety'];
    const categoryScores: Record<string, number> = {};

    categories.forEach(category => {
      let totalWeightedScore = 0;
      let totalWeight = 0;

      template.criteria
        .filter(criteria => criteria.category === category)
        .forEach(criteria => {
          const result = criteriaResults[criteria.id];
          if (result && result.option) {
            const option = criteria.options.find(opt => opt.value === result.option);
            if (option) {
              totalWeightedScore += (option.score * criteria.weight);
              totalWeight += criteria.weight;
            }
          }
        });

      categoryScores[category] = totalWeight > 0 ? Math.round(totalWeightedScore / totalWeight) : 0;
    });

    return categoryScores;
  }, [criteriaResults, template]);

  // Determine final assessment
  const getFinalAssessment = useCallback((score: number): 'pass' | 'fail' | 'conditional' => {
    if (score >= template.passThreshold) return 'pass';
    if (score >= template.conditionalThreshold) return 'conditional';
    return 'fail';
  }, [template]);

  // Generate recommendations
  const generateRecommendations = useCallback((score: number, categoryScores: Record<string, number>): string[] => {
    const recommendations: string[] = [];

    if (score < template.passThreshold) {
      recommendations.push('Panel requires attention before approval');
    }

    Object.entries(categoryScores).forEach(([category, categoryScore]) => {
      if (categoryScore < 80) {
        const categoryName = category.charAt(0).toUpperCase() + category.slice(1);
        recommendations.push(`Improve ${categoryName.toLowerCase()} quality (current: ${categoryScore}%)`);
      }
    });

    // Check for specific criteria failures
    template.criteria.forEach(criteria => {
      const result = criteriaResults[criteria.id];
      if (result && result.option) {
        const option = criteria.options.find(opt => opt.value === result.option);
        if (option && option.score < 70) {
          recommendations.push(`Address ${criteria.name.toLowerCase()} issues`);
        }
      }
    });

    if (recommendations.length === 0) {
      recommendations.push('Panel meets all quality standards');
    }

    return recommendations;
  }, [template, criteriaResults]);

  // Handle criteria selection
  const handleCriteriaSelection = useCallback((criteriaId: string, option: string) => {
    setCriteriaResults(prev => ({
      ...prev,
      [criteriaId]: {
        ...prev[criteriaId],
        option,
        notes: prev[criteriaId]?.notes || '',
        images: prev[criteriaId]?.images || []
      }
    }));
  }, []);

  // Handle notes update
  const handleNotesUpdate = useCallback((criteriaId: string, notes: string) => {
    setCriteriaResults(prev => ({
      ...prev,
      [criteriaId]: {
        ...prev[criteriaId],
        option: prev[criteriaId]?.option || '',
        notes,
        images: prev[criteriaId]?.images || []
      }
    }));
  }, []);

  // Handle image capture (mock implementation)
  const handleImageCapture = useCallback((criteriaId: string) => {
    // TODO: Implement actual image capture
    const mockImage = `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==`;
    
    setCriteriaResults(prev => ({
      ...prev,
      [criteriaId]: {
        ...prev[criteriaId],
        option: prev[criteriaId]?.option || '',
        notes: prev[criteriaId]?.notes || '',
        images: [...(prev[criteriaId]?.images || []), mockImage]
      }
    }));
  }, []);

  // Complete inspection
  const completeInspection = useCallback(async () => {
    const overallScore = calculateScore();
    const categoryScores = calculateCategoryScores();
    const finalAssessment = getFinalAssessment(overallScore);
    const recommendations = generateRecommendations(overallScore, categoryScores);

    const result: QualityInspectionResult = {
      inspectionId: `qi-${Date.now()}`,
      panelId,
      operatorId,
      timestamp: new Date().toISOString(),
      overallScore,
      categoryScores: categoryScores as any,
      criteriaResults: Object.entries(criteriaResults).map(([criteriaId, result]) => {
        const criteria = template.criteria.find(c => c.id === criteriaId);
        const option = criteria?.options.find(opt => opt.value === result.option);
        return {
          criteriaId,
          selectedOption: result.option,
          score: option?.score || 0,
          notes: result.notes,
          images: result.images
        };
      }),
      finalAssessment,
      recommendations,
      inspectorNotes,
      nextInspectionDate: finalAssessment === 'conditional' ? 
        new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() : undefined
    };

    try {
      await onInspectionComplete(result);
    } catch (error) {
      console.error('Error completing inspection:', error);
      setErrorMessage('Failed to save inspection results');
    }
  }, [calculateScore, calculateCategoryScores, getFinalAssessment, generateRecommendations, criteriaResults, template, panelId, operatorId, inspectorNotes, onInspectionComplete]);

  // Check if all required criteria are completed
  const allRequiredCompleted = template.criteria.every(criteria => 
    !criteria.required || (criteriaResults[criteria.id]?.option)
  );

  // Get current criteria
  const currentCriteria = template.criteria[currentCriteriaIndex];
  const currentResult = criteriaResults[currentCriteria.id];

  const overallScore = calculateScore();
  const categoryScores = calculateCategoryScores();
  const finalAssessment = getFinalAssessment(overallScore);

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="text-center">
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Quality Inspection</h2>
        <p className="text-sm text-gray-600">Panel ID: {panelId} | Type: {panelType}W</p>
        <p className="text-xs text-gray-500">Template: {template.name} v{template.version}</p>
      </div>

      {/* Progress Indicator */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-medium text-gray-900">Inspection Progress</h3>
          <span className="text-sm text-gray-600">
            {currentCriteriaIndex + 1} of {template.criteria.length}
          </span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div 
            className="bg-blue-600 h-2 rounded-full transition-all duration-300"
            style={{ width: `${((currentCriteriaIndex + 1) / template.criteria.length) * 100}%` }}
          />
        </div>
      </Card>

      {/* Current Criteria */}
      {!showSummary && currentCriteria && (
        <Card className="p-6">
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-medium text-gray-900">{currentCriteria.name}</h3>
              <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                {currentCriteria.category} • Weight: {currentCriteria.weight}%
              </span>
            </div>
            <p className="text-gray-600 mb-4">{currentCriteria.description}</p>
          </div>

          {/* Options */}
          <div className="space-y-3 mb-6">
            {currentCriteria.options.map((option) => (
              <label key={option.value} className="flex items-start space-x-3 cursor-pointer">
                <input
                  type="radio"
                  name={currentCriteria.id}
                  value={option.value}
                  checked={currentResult?.option === option.value}
                  onChange={(e) => handleCriteriaSelection(currentCriteria.id, e.target.value)}
                  className="mt-1 h-4 w-4 text-blue-600"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-gray-900">{option.label}</span>
                    <span className="text-sm text-gray-500">{option.score}%</span>
                  </div>
                  <p className="text-sm text-gray-600 mt-1">{option.description}</p>
                </div>
              </label>
            ))}
          </div>

          {/* Notes */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Inspector Notes
            </label>
            <textarea
              value={currentResult?.notes || ''}
              onChange={(e) => handleNotesUpdate(currentCriteria.id, e.target.value)}
              placeholder="Add any additional observations or notes..."
              className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              rows={3}
            />
          </div>

          {/* Image Capture */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Reference Images
            </label>
            <div className="flex items-center space-x-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleImageCapture(currentCriteria.id)}
              >
                <CameraIcon className="h-4 w-4 mr-1" />
                Capture Image
              </Button>
              {currentResult?.images && currentResult.images.length > 0 && (
                <span className="text-sm text-gray-600">
                  {currentResult.images.length} image(s) captured
                </span>
              )}
            </div>
            {currentResult?.images && currentResult.images.length > 0 && (
              <div className="mt-2 flex space-x-2">
                {currentResult.images.map((image, index) => (
                  <img
                    key={index}
                    src={image}
                    alt={`Reference ${index + 1}`}
                    className="w-16 h-16 object-cover rounded border cursor-pointer"
                    onClick={() => {
                      setSelectedImage(image);
                      setShowImageModal(true);
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Navigation */}
          <div className="flex justify-between">
            <Button
              variant="outline"
              onClick={() => setCurrentCriteriaIndex(Math.max(0, currentCriteriaIndex - 1))}
              disabled={currentCriteriaIndex === 0}
            >
              Previous
            </Button>
            <Button
              onClick={() => {
                if (currentCriteriaIndex < template.criteria.length - 1) {
                  setCurrentCriteriaIndex(currentCriteriaIndex + 1);
                } else {
                  setShowSummary(true);
                }
              }}
              disabled={!currentResult?.option}
            >
              {currentCriteriaIndex < template.criteria.length - 1 ? 'Next' : 'Review'}
            </Button>
          </div>
        </Card>
      )}

      {/* Summary */}
      {showSummary && (
        <div className="space-y-6">
          {/* Overall Score */}
          <Card className="p-6">
            <div className="text-center">
              <div className="flex items-center justify-center space-x-2 mb-4">
                {finalAssessment === 'pass' && <CheckCircleIcon className="h-8 w-8 text-green-600" />}
                {finalAssessment === 'conditional' && <ExclamationTriangleIcon className="h-8 w-8 text-yellow-600" />}
                {finalAssessment === 'fail' && <XCircleIcon className="h-8 w-8 text-red-600" />}
                <h3 className="text-2xl font-bold text-gray-900">
                  Overall Score: {overallScore}%
                </h3>
              </div>
              <p className={`text-lg font-medium ${
                finalAssessment === 'pass' ? 'text-green-600' :
                finalAssessment === 'conditional' ? 'text-yellow-600' :
                'text-red-600'
              }`}>
                {finalAssessment.toUpperCase()}
              </p>
            </div>
          </Card>

          {/* Category Scores */}
          <Card className="p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Category Scores</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {Object.entries(categoryScores).map(([category, score]) => (
                <div key={category} className="text-center">
                  <div className="text-2xl font-bold text-gray-900">{score}%</div>
                  <div className="text-sm text-gray-600 capitalize">{category}</div>
                </div>
              ))}
            </div>
          </Card>

          {/* Recommendations */}
          <Card className="p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Recommendations</h3>
            <ul className="space-y-2">
              {generateRecommendations(overallScore, categoryScores).map((recommendation, index) => (
                <li key={index} className="flex items-start space-x-2">
                  <InformationCircleIcon className="h-5 w-5 text-blue-500 mt-0.5 flex-shrink-0" />
                  <span className="text-gray-700">{recommendation}</span>
                </li>
              ))}
            </ul>
          </Card>

          {/* Final Notes */}
          <Card className="p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Final Inspector Notes</h3>
            <textarea
              value={inspectorNotes}
              onChange={(e) => setInspectorNotes(e.target.value)}
              placeholder="Add any final observations or comments..."
              className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              rows={4}
            />
          </Card>

          {/* Action Buttons */}
          <div className="flex justify-end space-x-3">
            <Button variant="outline" onClick={() => setShowSummary(false)}>
              Back to Inspection
            </Button>
            <Button
              onClick={completeInspection}
              disabled={!allRequiredCompleted || isLoading}
              className="min-w-[120px]"
            >
              {isLoading ? <LoadingSpinner size="sm" /> : 'Complete Inspection'}
            </Button>
          </div>
        </div>
      )}

      {/* Error Display */}
      {errorMessage && (
        <Card className="p-4 bg-red-50 border-red-200">
          <div className="flex items-center space-x-2">
            <ExclamationTriangleIcon className="h-5 w-5 text-red-600" />
            <span className="text-red-800">{errorMessage}</span>
          </div>
        </Card>
      )}

      {/* Image Modal */}
      <Modal
        isOpen={showImageModal}
        onClose={() => setShowImageModal(false)}
        title="Reference Image"
        size="lg"
      >
        <div className="text-center">
          <img 
            src={selectedImage} 
            alt="Reference Image" 
            className="max-w-full h-auto rounded-lg"
          />
        </div>
      </Modal>

      {/* Cancel Button (only show when not in summary) */}
      {!showSummary && (
        <div className="flex justify-start">
          <Button variant="outline" onClick={onCancel}>
            Cancel Inspection
          </Button>
        </div>
      )}
    </div>
  );
}
