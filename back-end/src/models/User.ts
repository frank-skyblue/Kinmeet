import mongoose, { Document, Schema, Types } from 'mongoose';
import bcrypt from 'bcryptjs';

type LookingForType = 'Friendship' | 'Networking' | 'Support';

export const ACCOUNT_STATUSES = ['active', 'deactivated'] as const;

export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export interface ChannelPreferences {
	email: boolean;
	push: boolean;
}

export interface NotificationPreferences {
	/** Alerts when someone with the same home and current country joins. */
	newPeopleNearby: ChannelPreferences & {
		/** When alerts were last turned on from fully off. Earlier arrivals are not "new". */
		since?: Date;
	};
	communityUpdates: ChannelPreferences & {
		since?: Date;
	};
	newMessages: ChannelPreferences & {
		since?: Date;
	};
	connectionRequests: ChannelPreferences & {
		since?: Date;
	};
	acceptedRequests: ChannelPreferences & {
		since?: Date;
	}
}

export interface IUser extends Document {
	email: string;
	username?: string;
	password: string;
	firstName: string;
	lastName: string;
	about?: string;
	jobTitle?: string;
	company?: string;
	industry?: string;
	educationLevel?: string;
	institution?: string;
	graduationYear?: number;
	homeCountry: string;
	currentProvince: string;
	currentCountry: string;
	currentCity?: string;
	languages: string[];
	interests: string[];
	lookingFor: LookingForType[];
	photo?: string;
	dateOfBirth?: Date;
	gender?: string;
	profileComplete: boolean;
	blockedUsers: Types.ObjectId[];
	accountStatus: AccountStatus;
	deactivatedAt?: Date;
	tokenVersion: number;
	/** When the user joined their current Discover group (signup, profile completion, or a country change). */
	groupJoinedAt?: Date;
	notificationPreferences: NotificationPreferences;
	/** Last "new people nearby" alert; email and push share one cooldown. */
	lastNewPeopleAlertAt?: Date;
	_id: Types.ObjectId;
	createdAt: Date;
	updatedAt: Date;
	comparePassword(candidatePassword: string): Promise<boolean>;
}

const UserSchema: Schema<IUser> = new Schema(
	{
		email: {
			type: String,
			required: true,
			unique: true,
			lowercase: true,
			trim: true,
		},
		username: {
			type: String,
			unique: true,
			sparse: true,
			lowercase: true,
			trim: true,
			minlength: 3,
			maxlength: 30,
		},
		password: { type: String, required: true },
		firstName: { type: String, required: true },
		lastName: { type: String, required: true },
		about: { type: String, maxlength: 500 },
		jobTitle: { type: String, trim: true },
		company: { type: String, trim: true },
		industry: { type: String, trim: true },
		educationLevel: {
			type: String,
			enum: [
				'High School',
				'Some College/University',
				'College Diploma',
				"Bachelor's Degree",
				"Master's Degree",
				'Doctorate / PhD',
				'Trade School',
				'Other',
			],
			trim: true,
		},
		institution: { type: String, trim: true },
		graduationYear: { type: Number, min: 1950, max: 2100 },
		homeCountry: { type: String, required: true },
		currentProvince: { type: String, required: true },
		currentCountry: { type: String, required: true },
		currentCity: { type: String, trim: true },
		languages: [{ type: String, required: true }],
		interests: [{ type: String }],
		lookingFor: [
			{ type: String, enum: ['Friendship', 'Networking', 'Support'] },
		],
		photo: { type: String },
		dateOfBirth: { type: Date },
		gender: {
			type: String,
			enum: ['female', 'male', 'other'],
		},
		profileComplete: { type: Boolean, default: false },
		blockedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
		accountStatus: {
			type: String,
			enum: ACCOUNT_STATUSES,
			default: 'active',
			index: true,
		},
		deactivatedAt: { type: Date },
		tokenVersion: { type: Number, default: 0, select: false },
		groupJoinedAt: { type: Date, select: false },
		notificationPreferences: {
			type: new Schema(
				{
					newPeopleNearby: {
						type: new Schema(
							{
								email: { type: Boolean, default: false },
								push: { type: Boolean, default: false },
								since: { type: Date },
							},
							{ _id: false },
						),
						default: () => ({}),
					},
					newMessages: {
						type: new Schema(
							{
								email: { type: Boolean, default: false },
								push: { type: Boolean, default: false },
								since: { type: Date },
							},
							{ _id: false },
						),
					},
					connectionRequests: {
						type: new Schema(
							{
								email: { type: Boolean, default: false },
								push: { type: Boolean, default: false },
								since: { type: Date },
							},
							{ _id: false },
						),
					},
					acceptedRequests: {
						type: new Schema(
							{
								email: { type: Boolean, default: false },
								push: { type: Boolean, default: false },
								since: { type: Date },
							},
							{ _id: false },
						),
					},
					communityUpdates: {
						type: new Schema(
							{
								email: { type: Boolean, default: false },
								push: { type: Boolean, default: false },
								since: { type: Date },
							},
							{ _id: false },
						),
					},
				},
				{ _id: false },
			),
			default: () => ({}),
			select: false,
		},
		lastNewPeopleAlertAt: { type: Date, select: false },
	},
	{
		timestamps: true,
	},
);

// Discover reads one group (home + current country) newest first.
UserSchema.index({ homeCountry: 1, currentCountry: 1, createdAt: -1 });
// The alert sweep looks for groups with recent arrivals. Sparse: older accounts never set it.
UserSchema.index({ groupJoinedAt: 1 }, { sparse: true });

UserSchema.pre('save', async function () {
	if (!this.isModified('password')) return;
	try {
		const salt = await bcrypt.genSalt(10);
		this.password = await bcrypt.hash(this.password, salt);
	} catch (err) {
		throw err instanceof Error ? err : new Error(String(err));
	}
});

UserSchema.methods.comparePassword = async function (
	candidatePassword: string,
) {
	return bcrypt.compare(candidatePassword, this.password);
};

export const User = mongoose.model<IUser>('User', UserSchema);

// $ne rather than 'active' so users created before accountStatus existed still match.
export const ACTIVE_ACCOUNT_FILTER = {
	accountStatus: { $ne: 'deactivated' },
} as const;

export const isAccountDeactivated = async (userId: string): Promise<boolean> =>
	Boolean(await User.exists({ _id: userId, accountStatus: 'deactivated' }));
