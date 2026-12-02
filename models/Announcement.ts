
import mongoose, { Schema } from 'mongoose'

const AnnouncementSchema = new Schema({
    text: { type: String, default: '' },
    updatedAt: { type: Date, default: Date.now }
})

const Announcement = mongoose.model('Announcement', AnnouncementSchema)
export default Announcement

export async function getAnnouncementText(): Promise<string> {
    const doc = await Announcement.findOne().lean()
    return doc?.text ?? ''
}
