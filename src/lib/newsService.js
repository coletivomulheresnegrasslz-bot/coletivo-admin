
import { supabase } from './supabase'
import { uploadNewsImages } from './newsStorage'

const BUCKET = 'site-media'

async function removeImages(paths) {
    const validPaths = paths.filter(Boolean)

    if (!validPaths.length) return

    const { error } = await supabase.storage
        .from(BUCKET)
        .remove(validPaths)

    if (error) {
        console.error('Erro ao remover imagens do Storage:', error)
    }
}

export async function getNews() {
    const { data, error } = await supabase
        .from('news')
        .select('*')
        .order('published_on', { ascending: false })

    if (error) throw error

    return data
}

export async function createNews(news, imageFile) {
    let imagePaths = {}

    try {
        if (imageFile) {
            imagePaths = await uploadNewsImages(imageFile)
        }

        const { data: userData, error: userError } =
            await supabase.auth.getUser()

        if (userError) throw userError

        const publicationType =
            news.publication_type === 'internal' ? 'internal' : 'external'
        const isInternal = publicationType === 'internal'

        const { data, error } = await supabase
            .from('news')
            .insert({
                publication_type: publicationType,
                title: news.title,
                source: news.source,
                category: news.category,
                url: isInternal ? null : news.url,
                subtitle: isInternal ? news.subtitle || null : null,
                content: isInternal ? news.content : null,
                published_on: news.published_on,
                status: news.status || 'draft',
                created_by: userData.user.id,
                ...imagePaths,
            })
            .select()
            .single()

        if (error) throw error

        return data
    } catch (error) {
        await removeImages(Object.values(imagePaths))
        throw error
    }
}

export async function updateNews(id, news, imageFile) {
    let newImagePaths = {}

    try {
        if (imageFile) {
            newImagePaths = await uploadNewsImages(imageFile)
        }

        const { data: currentNews, error: fetchError } = await supabase
            .from('news')
            .select('image_path, thumb_path')
            .eq('id', id)
            .single()

        if (fetchError) throw fetchError

        const publicationType =
            news.publication_type === 'internal' ? 'internal' : 'external'
        const isInternal = publicationType === 'internal'

        const updates = {
            publication_type: publicationType,
            title: news.title,
            source: news.source,
            category: news.category,
            url: isInternal ? null : news.url,
            subtitle: isInternal ? news.subtitle || null : null,
            content: isInternal ? news.content : null,
            published_on: news.published_on,
            status: news.status,
            ...newImagePaths,
        }

        const { data, error } = await supabase
            .from('news')
            .update(updates)
            .eq('id', id)
            .select()
            .single()

        if (error) throw error

        if (imageFile) {
            await removeImages([
                currentNews.image_path,
                currentNews.thumb_path,
            ])
        }

        return data
    } catch (error) {
        await removeImages(Object.values(newImagePaths))
        throw error
    }
}

export async function updateNewsStatus(id, status) {
    const { data, error } = await supabase
        .from('news')
        .update({ status })
        .eq('id', id)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function deleteNews(id) {
    const { data: news, error: fetchError } = await supabase
        .from('news')
        .select('image_path, thumb_path')
        .eq('id', id)
        .single()

    if (fetchError) throw fetchError

    const { error } = await supabase
        .from('news')
        .delete()
        .eq('id', id)

    if (error) throw error

    await removeImages([
        news.image_path,
        news.thumb_path,
    ])
}

export function getNewsImageUrl(path) {
    if (!path) return null

    const { data } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(path)

    return data.publicUrl
}
