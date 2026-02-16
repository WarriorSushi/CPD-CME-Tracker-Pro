import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Platform,
  Alert,
  KeyboardAvoidingView,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { StandardHeader, Button, SvgIcon } from '../../components';
import { theme } from '../../constants/theme';
import { useCycle } from '../../contexts/CycleContext';
import { TrackingCycle } from '../../types';

const CYCLE_COLORS = [
  '#3B82F6', // blue
  '#10B981', // emerald
  '#F59E0B', // amber
  '#EF4444', // red
  '#8B5CF6', // violet
  '#EC4899', // pink
  '#06B6D4', // cyan
  '#F97316', // orange
];

interface Props {
  navigation: any;
  route: any;
}

export const AddCycleScreen: React.FC<Props> = ({ navigation, route }) => {
  const { createCycle, updateCycle } = useCycle();
  const editCycle: TrackingCycle | undefined = route.params?.editCycle;
  const isEditMode = !!editCycle;

  // Form state
  const [name, setName] = useState(editCycle?.name || '');
  const [requiredCredits, setRequiredCredits] = useState(
    editCycle?.requiredCredits?.toString() || ''
  );
  const [startDate, setStartDate] = useState(
    editCycle?.startDate ? new Date(editCycle.startDate) : new Date()
  );
  const [endDate, setEndDate] = useState(
    editCycle?.endDate ? new Date(editCycle.endDate) : new Date(new Date().setFullYear(new Date().getFullYear() + 1))
  );
  const [selectedColor, setSelectedColor] = useState(editCycle?.color || CYCLE_COLORS[0]);
  const [notes, setNotes] = useState(editCycle?.notes || '');

  // Date picker state
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  // Saving state
  const [isSaving, setIsSaving] = useState(false);

  const formatDate = (date: Date): string => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
  };

  const handleStartDateChange = (event: any, selectedDate?: Date) => {
    setShowStartPicker(Platform.OS === 'ios');
    if (selectedDate) {
      setStartDate(selectedDate);
      // If end date is before new start date, adjust it
      if (selectedDate > endDate) {
        const newEndDate = new Date(selectedDate);
        newEndDate.setFullYear(newEndDate.getFullYear() + 1);
        setEndDate(newEndDate);
      }
    }
  };

  const handleEndDateChange = (event: any, selectedDate?: Date) => {
    setShowEndPicker(Platform.OS === 'ios');
    if (selectedDate) {
      setEndDate(selectedDate);
    }
  };

  const validateForm = (): boolean => {
    if (!name.trim()) {
      Alert.alert('Validation Error', 'Please enter a cycle name');
      return false;
    }

    if (!requiredCredits.trim()) {
      Alert.alert('Validation Error', 'Please enter required credits');
      return false;
    }

    const creditsNum = parseFloat(requiredCredits);
    if (isNaN(creditsNum) || creditsNum <= 0) {
      Alert.alert('Validation Error', 'Required credits must be a positive number');
      return false;
    }

    if (endDate <= startDate) {
      Alert.alert('Validation Error', 'End date must be after start date');
      return false;
    }

    return true;
  };

  const handleSave = async () => {
    if (!validateForm()) {
      return;
    }

    setIsSaving(true);

    const cycleData = {
      name: name.trim(),
      requiredCredits: parseFloat(requiredCredits),
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      color: selectedColor,
      notes: notes.trim() || undefined,
      isActive: true,
      sortOrder: editCycle?.sortOrder || 0,
    };

    try {
      let result;
      if (isEditMode && editCycle) {
        result = await updateCycle(editCycle.id, cycleData);
      } else {
        result = await createCycle(cycleData);
      }

      if (result.success) {
        navigation.goBack();
      } else {
        Alert.alert('Error', result.error || 'Failed to save cycle');
      }
    } catch (error) {
      Alert.alert('Error', 'An unexpected error occurred');
      __DEV__ && console.error('Save cycle error:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StandardHeader
        title={isEditMode ? 'Edit Cycle' : 'Add Cycle'}
        onBackPress={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Cycle Name */}
        <View style={styles.fieldContainer}>
          <Text style={styles.label}>Cycle Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., State Medical License"
            placeholderTextColor={theme.colors.text.disabled}
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            returnKeyType="next"
          />
        </View>

        {/* Required Credits */}
        <View style={styles.fieldContainer}>
          <Text style={styles.label}>Required Credits</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., 50"
            placeholderTextColor={theme.colors.text.disabled}
            value={requiredCredits}
            onChangeText={setRequiredCredits}
            keyboardType="decimal-pad"
            returnKeyType="next"
          />
        </View>

        {/* Start Date */}
        <View style={styles.fieldContainer}>
          <Text style={styles.label}>Start Date</Text>
          <TouchableOpacity
            style={styles.dateInput}
            onPress={() => setShowStartPicker(true)}
          >
            <Text style={styles.dateInputText}>{formatDate(startDate)}</Text>
            <SvgIcon name="calendar" size={20} color={theme.colors.gray[400]} />
          </TouchableOpacity>
        </View>

        {showStartPicker && (
          <DateTimePicker
            value={startDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={handleStartDateChange}
          />
        )}

        {/* End Date */}
        <View style={styles.fieldContainer}>
          <Text style={styles.label}>End Date</Text>
          <TouchableOpacity
            style={styles.dateInput}
            onPress={() => setShowEndPicker(true)}
          >
            <Text style={styles.dateInputText}>{formatDate(endDate)}</Text>
            <SvgIcon name="calendar" size={20} color={theme.colors.gray[400]} />
          </TouchableOpacity>
        </View>

        {showEndPicker && (
          <DateTimePicker
            value={endDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={handleEndDateChange}
            minimumDate={startDate}
          />
        )}

        {/* Color Picker */}
        <View style={styles.fieldContainer}>
          <Text style={styles.label}>Color</Text>
          <View style={styles.colorPickerContainer}>
            {CYCLE_COLORS.map((color) => (
              <TouchableOpacity
                key={color}
                style={[
                  styles.colorCircle,
                  { backgroundColor: color },
                  selectedColor === color && styles.colorCircleSelected,
                ]}
                onPress={() => setSelectedColor(color)}
                activeOpacity={0.7}
              >
                {selectedColor === color && (
                  <SvgIcon name="checkmark" size={20} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Notes */}
        <View style={styles.fieldContainer}>
          <Text style={styles.label}>Notes (Optional)</Text>
          <TextInput
            style={[styles.input, styles.notesInput]}
            placeholder="e.g., Must include 10 hours of ethics"
            placeholderTextColor={theme.colors.text.disabled}
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
        </View>

        {/* Save Button */}
        <Button
          title={isEditMode ? 'Save Changes' : 'Save Cycle'}
          variant="primary"
          onPress={handleSave}
          loading={isSaving}
          disabled={isSaving}
          style={styles.saveButton}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing[4],
    paddingBottom: theme.spacing[8],
  },
  fieldContainer: {
    marginBottom: theme.spacing[5],
  },
  label: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[2],
  },
  input: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border.light,
    borderRadius: theme.borderRadius.base,
    padding: theme.spacing[3],
    fontSize: theme.typography.fontSize.base,
    color: theme.colors.text.primary,
  },
  notesInput: {
    minHeight: 100,
    paddingTop: theme.spacing[3],
  },
  dateInput: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border.light,
    borderRadius: theme.borderRadius.base,
    padding: theme.spacing[3],
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateInputText: {
    fontSize: theme.typography.fontSize.base,
    color: theme.colors.text.primary,
  },
  colorPickerContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing[3],
  },
  colorCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorCircleSelected: {
    borderColor: theme.colors.text.primary,
    borderWidth: 3,
  },
  saveButton: {
    marginTop: theme.spacing[4],
  },
});
