
import mongoose, { Schema } from 'mongoose'

const CurrentWeekOverrideSchema = new Schema({
    weekId: { type: String, default: '' },
    edupageWeek: { type: String, default: '' },
    updatedAt: { type: Date, default: Date.now }
})

export default mongoose.model('CurrentWeekOverride', CurrentWeekOverrideSchema)