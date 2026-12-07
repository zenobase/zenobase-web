<script setup lang="ts">
import moment from 'moment';
import { inject, nextTick, ref, watch } from 'vue';
import api from '../api';
import { isLocalDev } from '../authClient';
import { type AlertApi, alertKey } from '../composables/useAlert';
import { getNumericFieldNames, getUnitsForField, TIMESTAMP_SUBFIELDS } from '../utils/fieldRegistry';

const props = defineProps<{
	bucketId: string;
	modelValue: boolean;
	initialType?: string;
}>();

const emit = defineEmits<{
	'update:modelValue': [value: boolean];
	created: [taskId: string];
}>();

const alertApi = inject<AlertApi>(alertKey)!;

interface FieldOption {
	value: unknown;
	label: string;
}

interface SettingsField {
	key: string;
	label: string;
	type: 'text' | 'date' | 'radio' | 'checkbox' | 'select';
	default: unknown;
	required?: boolean;
	help?: string;
	htmlHelp?: string;
	placeholder?: string;
	options?: FieldOption[] | string;
	checkboxLabel?: string;
}

interface TaskType {
	id: string;
	description: string;
	url?: string;
	// Shown before the user authorizes, for providers whose policies require telling users how their data is used
	disclosure?: string;
	fields: SettingsField[];
}

function googleHealthDisclosure(data: string): string {
	return `Zenobase collects ${data} data from Google Health to store it as events in this bucket, so that you can chart, analyze and export it.`;
}

function markerDefault(spec: string): string {
	if (spec.startsWith('months-')) {
		return moment().subtract(parseInt(spec.substring(7), 10), 'months').startOf('month').format('YYYY-MM-DD');
	}
	if (spec.startsWith('weeks-')) {
		return moment().subtract(parseInt(spec.substring(6), 10), 'weeks').format('YYYY-MM-DD');
	}
	return spec;
}

const timezones = Intl.supportedValuesOf('timeZone');
const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const types: TaskType[] = [
	...(isLocalDev
		? [
				{
					id: 'demo',
					description: 'Creates demo events.',
					fields: [{ key: 'tag', label: 'Tag', type: 'text', default: 'demo', required: true }],
				} as TaskType,
			]
		: []),
	{
		id: 'foursquare',
		description: 'Creates an event for each place visited.',
		url: 'https://foursquare.com/',
		fields: [{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' }],
	},
	{
		id: 'goodreads',
		description: 'Creates an event for each book read.',
		url: 'https://www.goodreads.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'Book', required: true },
			{ key: 'shelf', label: 'Shelf', type: 'text', default: 'read', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: '2007-01-01' },
		],
	},
	{
		id: 'google-health-activities',
		description: 'Creates an event for each exercise session recorded in Google Health.',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('exercise'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{
				key: 'metric',
				label: 'Units',
				type: 'radio',
				default: true,
				options: [
					{ value: true, label: 'metric' },
					{ value: false, label: 'imperial' },
				],
			},
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'google-health-burn',
		description: 'Creates an event for the number of calories burned each day or hour.',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('calories burned'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'tag', label: 'Tag', type: 'text', default: 'burn', required: true },
			{
				key: 'hourly',
				label: 'Interval',
				type: 'radio',
				default: false,
				options: [
					{ value: false, label: 'day' },
					{ value: true, label: 'hour' },
				],
			},
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'google-health-cardio',
		description: 'Creates an event for the daily resting heart rate, or the hourly heart rate.',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('heart rate'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'tag', label: 'Tag', type: 'text', default: 'heart rate', required: true },
			{
				key: 'hourly',
				label: 'Interval',
				type: 'radio',
				default: false,
				options: [
					{ value: false, label: 'day (resting heart rate)' },
					{ value: true, label: 'hour' },
				],
			},
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'google-health-food',
		description: 'Creates an event for each nutrition entry.',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('nutrition'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'tag', label: 'Tag', type: 'text', default: 'food', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'google-health-hrv',
		description: 'Creates an event for the daily heart rate variability (RMSSD).',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('heart rate variability'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'tag', label: 'Tag', type: 'text', default: 'hrv', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'google-health-respiratory',
		description: 'Creates an event for each respiratory rate measurement.',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('respiratory rate'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'tag', label: 'Tag', type: 'text', default: 'respiration', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'google-health-sleep',
		description: 'Creates an event for each period of sleep.',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('sleep'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'tag', label: 'Tag', type: 'text', default: 'sleep', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'google-health-spo2',
		description: 'Creates an event for the daily oxygen saturation.',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('blood oxygen'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'tag', label: 'Tag', type: 'text', default: 'spo2', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'google-health-steps',
		description: 'Creates an event for the number of steps each day or hour.',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('step count'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'tag', label: 'Tag', type: 'text', default: 'steps', required: true },
			{
				key: 'hourly',
				label: 'Interval',
				type: 'radio',
				default: false,
				options: [
					{ value: false, label: 'day' },
					{ value: true, label: 'hour' },
				],
			},
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'google-health-temperature',
		description: 'Creates an event for the nightly skin temperature.',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('skin temperature'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'tag', label: 'Tag', type: 'text', default: 'temperature', required: true },
			{
				key: 'metric',
				label: 'Units',
				type: 'radio',
				default: true,
				options: [
					{ value: true, label: 'Celsius' },
					{ value: false, label: 'Fahrenheit' },
				],
			},
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'google-health-weight',
		description: 'Creates an event for each body weight and body fat measurement.',
		url: 'https://health.google/',
		disclosure: googleHealthDisclosure('weight and body fat'),
		fields: [
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'tag', label: 'Tag', type: 'text', default: 'weight', required: true },
			{
				key: 'metric',
				label: 'Units',
				type: 'radio',
				default: true,
				options: [
					{ value: true, label: 'metric' },
					{ value: false, label: 'imperial' },
				],
			},
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'hexoskin-activities',
		description: 'Creates an event for each activity.',
		url: 'https://www.hexoskin.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'Training', required: true },
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'hexoskin-sleep',
		description: 'Creates an event for each period of sleep.',
		url: 'https://www.hexoskin.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'Sleep', required: true },
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'lastfm-tracks',
		description: 'Creates an event for each track played.',
		url: 'https://www.last.fm/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'track', required: true },
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'mapmyfitness-activities',
		description: 'Creates an event for each activity.',
		url: 'https://www.mapmyfitness.com/',
		fields: [{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' }],
	},
	{
		id: 'mapmyfitness-sleep',
		description: 'Creates an event for each period of sleep.',
		url: 'https://www.mapmyfitness.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'Sleep', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'mapmyfitness-weight',
		description: 'Creates an event for each body weight measurement.',
		url: 'https://www.mapmyfitness.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'Body', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'netatmo',
		description: 'Creates events for weather station measurements.',
		url: 'https://www.netatmo.com/',
		fields: [
			{ key: 'modules', label: 'Modules', type: 'checkbox', default: true, checkboxLabel: 'include data from modules, not just the main station' },
			{
				key: 'hourly',
				label: 'Interval',
				type: 'radio',
				default: true,
				options: [
					{ value: false, label: '5 min' },
					{ value: true, label: '1 h' },
				],
			},
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'oura-steps',
		description: 'Creates an event for the number of steps and calories burned each day.',
		url: 'https://ouraring.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'Steps', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-6' },
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
		],
	},
	{
		id: 'oura-sleep',
		description: 'Creates an event for each period of sleep.',
		url: 'https://ouraring.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'Sleep', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-6' },
		],
	},
	{
		id: 'oura-readiness',
		description: 'Creates an event for the readiness score for each day.',
		url: 'https://ouraring.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'Readiness', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-6' },
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
		],
	},
	{
		id: 'rescuetime-productivity',
		description: 'Creates an event for every hour the computer was used.',
		url: 'https://www.rescuetime.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: '', placeholder: 'optional tag' },
			{
				key: 'kind',
				label: 'Break down by',
				type: 'select',
				default: 'efficiency',
				required: true,
				options: [
					{ value: 'efficiency', label: 'None' },
					{ value: 'overview', label: 'Category' },
					{ value: 'category', label: 'Sub-Category' },
				],
			},
			{
				key: 'source',
				label: 'Source',
				type: 'select',
				default: '',
				options: [
					{ value: '', label: 'All' },
					{ value: 'computers', label: 'Computers' },
					{ value: 'mobile', label: 'Mobile' },
					{ value: 'offline', label: 'Offline' },
				],
			},
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3', help: 'Only data older than 30 days can be retrieved from free RescueTime accounts.' },
		],
	},
	{
		id: 'sleepcloud',
		description: 'Creates an event for each period of sleep.',
		url: 'https://sites.google.com/site/sleepasandroid/sleepcloud',
		fields: [{ key: 'tag', label: 'Tag', type: 'text', default: 'sleep', required: true }],
	},
	{
		id: 'strava-activities',
		description: 'Creates an event for each activity.',
		url: 'https://www.strava.com/',
		fields: [
			{ key: 'metric', label: '', type: 'checkbox', default: false, checkboxLabel: 'use metric units' },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'trakt',
		description: 'Creates an event for each movie or episode watched.',
		url: 'https://trakt.tv/',
		fields: [{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' }],
	},
	{
		id: 'wakatime',
		description: 'Creates an event for every period of time logged for a project.',
		url: 'https://wakatime.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'project', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'weeks-2', help: 'Must be no more than two weeks in the past for free WakaTime accounts.' },
		],
	},
	{
		id: 'withings-cardio',
		description: 'Creates an event for each heart rate or blood pressure measurement.',
		url: 'https://www.withings.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'heart rate', required: true },
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'withings-sleep',
		description: 'Creates an event for each period of sleep.',
		url: 'https://www.withings.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'sleep', required: true },
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-3' },
		],
	},
	{
		id: 'withings-steps',
		description: 'Creates an event for the number of steps each day.',
		url: 'https://www.withings.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'steps', required: true },
			{ key: 'unit', label: 'Unit', type: 'select', default: 'mi', required: true, options: 'units:distance' },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'withings-weight',
		description: 'Creates an event for each body weight measurement.',
		url: 'https://www.withings.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'body', required: true },
			{ key: 'unit', label: 'Unit', type: 'select', default: 'lb', required: true, options: 'units:weight' },
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
	{
		id: 'withings-temperature',
		description: 'Creates an event for each body temperature measurement.',
		url: 'https://www.withings.com/',
		fields: [
			{ key: 'tag', label: 'Tag', type: 'text', default: 'body', required: true },
			{ key: 'unit', label: 'Unit', type: 'select', default: 'C', required: true, options: 'units:temperature' },
			{ key: 'timezone', label: 'Timezone', type: 'select', default: null, options: 'timezone', required: true },
			{ key: 'marker', label: 'Starting from', type: 'date', default: 'months-12' },
		],
	},
];

const visible = ref(false);
const message = ref('');
const selectedType = ref<TaskType>(types[0]);
const settings = ref<Record<string, unknown>>({});

function getSelectOptions(field: SettingsField): FieldOption[] {
	if (Array.isArray(field.options)) return field.options;
	if (field.options === 'timezone') return timezones.map((tz) => ({ value: tz, label: tz }));
	if (field.options === 'numeric-fields') return getNumericFieldNames().map((name) => ({ value: name, label: name }));
	if (field.options === 'timestamp-subfields') return TIMESTAMP_SUBFIELDS.map((sf) => ({ value: sf.value, label: sf.label }));
	if (typeof field.options === 'string' && field.options.startsWith('units:')) {
		const fieldName = field.options.substring(6);
		return getUnitsForField(fieldName).map((u) => ({ value: u, label: u }));
	}
	return [];
}

function resolveDefault(field: SettingsField): unknown {
	if (field.type === 'date' && typeof field.default === 'string') return markerDefault(field.default);
	if (field.options === 'timezone' && field.default === null) return userTimezone;
	return field.default;
}

function initSettings(taskType: TaskType) {
	const s: Record<string, unknown> = {};
	for (const field of taskType.fields) {
		s[field.key] = resolveDefault(field);
	}
	settings.value = s;
}

function init() {
	message.value = '';
	const initial = props.initialType ? types.find((t) => t.id === props.initialType) ?? types[0] : types[0];
	selectedType.value = initial;
	initSettings(initial);
}

watch(
	() => selectedType.value,
	(newType) => {
		initSettings(newType);
	},
);

async function create() {
	alertApi.clear();
	message.value = '';
	const filteredSettings: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(settings.value)) {
		if (value !== null && value !== undefined && value !== '') {
			filteredSettings[key] = value;
		}
	}
	try {
		const response = await api.post<{ '@id': string }>('/tasks/', {
			type: selectedType.value.id,
			bucket: props.bucketId,
			settings: Object.keys(filteredSettings).length > 0 ? filteredSettings : undefined,
		});
		close();
		emit('created', response.data['@id']);
	} catch {
		message.value = "Couldn't create task. Try again later or contact support.";
	}
}

function close() {
	visible.value = false;
	emit('update:modelValue', false);
}

watch(
	() => props.modelValue,
	(open) => {
		if (open) {
			init();
			nextTick().then(() => {
				visible.value = true;
			});
		} else {
			visible.value = false;
		}
	},
);
</script>

<template>
	<v-dialog v-model="visible" max-width="700" @update:model-value="!$event && close()">
		<v-card>
			<v-card-title class="d-flex align-center">
				Create Task
				<v-spacer />
				<v-btn icon="mdi-close" variant="text" density="compact" @click="close()" />
			</v-card-title>
			<v-form @submit.prevent="create()">
				<v-card-text>
					<v-alert v-if="message" type="error" variant="tonal" class="mb-4">{{ message }}</v-alert>
					<v-alert type="info" variant="tonal" class="mb-4">This task runs incrementally when the bucket is refreshed.</v-alert>
					<v-select label="Type" :items="types" item-title="id" item-value="id" return-object v-model="selectedType" />
					<div class="text-body-2 mb-4">
						{{ selectedType.description }}
						{{ ' ' }}
						<a v-if="selectedType.url" :href="selectedType.url" target="_blank">Source&hellip;</a>
					</div>
					<template v-for="field in selectedType.fields" :key="field.key">
						<v-text-field v-if="field.type === 'text'" :label="field.required ? field.label + ' *' : field.label" v-model="settings[field.key]" :required="field.required" :placeholder="field.placeholder" :hint="field.help" :persistent-hint="!!field.help" />
						<v-text-field v-else-if="field.type === 'date'" :label="field.label" type="date" v-model="settings[field.key]" :hint="field.help" :persistent-hint="!!field.help" />
						<v-radio-group v-else-if="field.type === 'radio' && Array.isArray(field.options)" :label="field.label" v-model="settings[field.key]">
							<v-radio v-for="opt in (field.options as FieldOption[])" :key="String(opt.value)" :label="opt.label" :value="opt.value" />
						</v-radio-group>
						<v-checkbox v-else-if="field.type === 'checkbox'" :label="field.checkboxLabel" v-model="settings[field.key]" />
						<v-select v-else-if="field.type === 'select'" :label="field.required ? field.label + ' *' : field.label" :items="getSelectOptions(field)" item-title="label" item-value="value" v-model="settings[field.key]" :required="field.required" :clearable="!field.required" :hint="field.help" :persistent-hint="!!field.help" />
					</template>
					<v-alert v-if="selectedType.disclosure" type="info" variant="tonal" density="compact">{{ selectedType.disclosure }}</v-alert>
				</v-card-text>
				<v-card-actions>
					<v-spacer />
					<v-btn type="submit" color="primary">Save</v-btn>
					<v-btn variant="text" @click="close()">Cancel</v-btn>
				</v-card-actions>
			</v-form>
		</v-card>
	</v-dialog>
</template>
